import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Area, Position } from '@shared/map/area';
import { PlacePreview } from '@shared/map/PlacePreview';
import type { ReportKind } from '@shared/reportNames';
import { ApiError } from '@/api/client';
import type { ContactChecks, Lamp } from '@/api/mapData';
import { sendReport } from '@/api/reports';
import ui from '@/components/ui.module.css';
import { CONSENT_VERSION } from '@/config/office';
import { usePreferences } from '@/i18n/Preferences';
import { CategoryField } from './CategoryField';
import { ContactFields } from './ContactFields';
import type { VerifiedContact } from './ContactVerificationBox';
import { forgetDraft, readDraft, saveDraft } from './draft';
import { PhotosField } from './PhotosField';
import {
  asksForWords,
  explainRefusal,
  FIELD_ORDER,
  findErrors,
  type ErrorName,
  type Field,
  type ReportValues,
} from './reportRules';
import { TextField } from './TextField';
import styles from './ReportForm.module.css';
import { usePhotos } from './usePhotos';

interface Props {
  kind: ReportKind;
  area: Area;
  position: Position;
  /** Only of a lamp report. */
  lamp: Lamp | null;
  checks: ContactChecks;
  choosePlace: string;
}

export function ReportForm({ kind, area, position, lamp, checks, choosePlace }: Props) {
  const { locale, theme, messages, formatDate } = usePreferences();
  const text = messages.form;
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const [draft] = useState(() => readDraft(kind));
  const [values, setValues] = useState(draft.values);
  const [errors, setErrors] = useState<Partial<Record<Field, ErrorName>>>({});
  const [refusal, setRefusal] = useState<ErrorName | null>(null);
  const [sending, setSending] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<VerifiedContact | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<VerifiedContact | null>(null);
  const handlePhoneVerified = useCallback((value: VerifiedContact | null) => {
    setVerifiedPhone(value);
    if (value) setErrors((current) => ({ ...current, phone: undefined }));
  }, []);
  const handleEmailVerified = useCallback((value: VerifiedContact | null) => {
    setVerifiedEmail(value);
    if (value) setErrors((current) => ({ ...current, email: undefined }));
  }, []);
  const photos = usePhotos();
  const photosLost = draft.photoCount > 0 && photos.photos.length === 0;
  const { latitude, longitude } = lamp ?? position;
  const withWords = asksForWords(kind, values.category);

  const sent = useRef(false);
  useEffect(() => {
    if (!sent.current) saveDraft({ ...draft, values, photoCount: photos.photos.length || draft.photoCount });
  }, [draft, values, photos.photos.length]);

  const change = (changed: Partial<ReportValues>) => {
    setValues((current) => ({ ...current, ...changed }));
    setErrors((current) => {
      const next = { ...current };
      for (const field of Object.keys(changed) as Field[]) delete next[field];
      // Another category may no longer need a description.
      if ('category' in changed) delete next.description;
      return next;
    });
  };
  const toFocus = useRef<Field | null>(null);
  // After the drawing: while the form is being sent its fields are disabled and cannot be focused.
  useEffect(() => {
    if (sending || !toFocus.current) return;
    form.current?.querySelector<HTMLElement>(`[name="${toFocus.current}"]`)?.focus();
    toFocus.current = null;
  });
  const showErrors = (found: Partial<Record<Field, ErrorName>>) => {
    setErrors(found);
    toFocus.current = FIELD_ORDER.find((field) => found[field]) ?? null;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || photos.loading) return;
    setRefusal(null);
    const found = findErrors(kind, values, checks, {
      phone: verifiedPhone?.target === values.phone,
      email: verifiedEmail?.target === values.email,
    });
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setSending(true);
    try {
      const receipt = await sendReport({
        fields: {
          kind,
          category: values.category,
          ...(lamp ? { lightPointId: String(lamp.id) } : { latitude: String(latitude), longitude: String(longitude) }),
          description: withWords ? values.description : '',
          name: values.name,
          phone: values.phone,
          email: values.email,
          ...(verifiedPhone && verifiedPhone.target === values.phone
            ? { phoneVerificationIntentId: verifiedPhone.intentId, phoneVerificationToken: verifiedPhone.token }
            : {}),
          ...(verifiedEmail && verifiedEmail.target === values.email
            ? { emailVerificationIntentId: verifiedEmail.intentId, emailVerificationToken: verifiedEmail.token }
            : {}),
          consentVersion: CONSENT_VERSION,
          locale,
          attemptId: draft.attemptId,
        },
        photos: photos.photos.map(({ file }) => file),
      });
      sent.current = true;
      forgetDraft();
      await navigate(`/moje#${receipt.token}`, { replace: true, state: { receipt } });
    } catch (error) {
      setSending(false);
      const { error: name, field } = explainRefusal(
        error instanceof ApiError ? error.code : 'UNKNOWN',
        error instanceof ApiError ? error.field : undefined,
      );
      if (field === 'photos') photos.setError(name);
      else if (field) showErrors({ [field]: name });
      else setRefusal(name);
    }
  };

  const say = (field: Field) => (errors[field] ? text.errors[errors[field]] : undefined);
  return (
    <form ref={form} className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
      <p className={styles.danger}>{text.danger}</p>
      <section className={ui.card} aria-label={messages.mine.place}>
        <div className={ui.preview}>
          <PlacePreview area={area} theme={theme} place={{ latitude, longitude }} />
        </div>
        <div className={styles.place}>
          {lamp && <strong>{messages.map.lampNumber(lamp.number)}</strong>}
          <Link to={choosePlace}>{text.changePlace}</Link>
        </div>
        {lamp?.reportedAt && <p className={ui.muted}>{messages.map.alreadyReported(formatDate(lamp.reportedAt))}</p>}
      </section>

      <fieldset className={styles.rest} disabled={sending}>
        <section className={ui.card}>
          <CategoryField
            kind={kind}
            value={values.category}
            error={say('category')}
            onChange={(category) => change({ category })}
          />
          {withWords && (
            <TextField
              name="description"
              label={text.description}
              hint={text.descriptionHint[kind]}
              value={values.description}
              error={say('description')}
              required={values.category === 'other'}
              multiline
              onChange={(description) => change({ description })}
            />
          )}
          {photosLost && <p className={ui.muted}>{text.photosLost}</p>}
          <PhotosField {...photos} />
        </section>
        <ContactFields
          values={values}
          checks={checks}
          verifiedPhone={verifiedPhone}
          verifiedEmail={verifiedEmail}
          onPhoneVerified={handlePhoneVerified}
          onEmailVerified={handleEmailVerified}
          say={say}
          onChange={change}
        />
        {refusal && (
          <p className={ui.error} role="alert">
            {text.errors[refusal]}
          </p>
        )}
        <button type="submit" className={ui.primary} disabled={photos.loading}>
          {sending ? text.sending : text.send}
        </button>
      </fieldset>
      <p className={styles.srOnly} role="status">
        {sending ? text.sending : ''}
      </p>
    </form>
  );
}
