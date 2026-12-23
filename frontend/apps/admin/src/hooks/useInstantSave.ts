import { useRef, useState } from 'react';
import { errorMessage } from '@admin/utils/errorMessage';

export interface Outcome {
  text: string;
  failed: boolean;
}

/**
 * A setting that is saved as soon as somebody changes it. Several quick changes are saved one after another, so the
 * last one always wins; when it cannot be saved, the page shows again what the server has.
 */
export function useInstantSave<Value>(loaded: Value, save: (value: Value) => Promise<Value>) {
  const [value, setValue] = useState(loaded);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const saved = useRef(loaded);
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);

  const change = (next: Value) => {
    setValue(next);
    setOutcome(null);
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      let result: Outcome = { text: 'Uložené.', failed: false };
      try {
        saved.current = await save(next);
      } catch (cause) {
        result = { text: errorMessage(cause, 'Zmenu sa nepodarilo uložiť. Skúste to znova.'), failed: true };
      }
      waiting.current -= 1;
      if (waiting.current > 0) return;
      setValue(saved.current);
      setOutcome(result);
    });
  };

  return { value, change, outcome };
}
