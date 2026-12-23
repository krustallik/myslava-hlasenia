# Príručka administrátora

Administrácia je na vlastnej adrese, inej ako mapa pre obyvateľov. Prihlásite sa menom a heslom, ktoré vám vytvoril iný
administrátor. Prihlásenie platí 30 dní; na cudzom počítači sa preto vždy odhláste.

> **Úradu o novom hlásení e-mail nepríde, dostávajú ich iba obyvatelia.** Dohodnite sa, kto a ako často sa do administrácie
> pozrie.

## Prehľad

Hore sú počty: nové hlásenia, tie, ktoré sa riešia, a koľko ich prišlo za mesiac. Kliknutím na číslo ich otvoríte. Pod nimi sú
najnovšie hlásenia – kliknite kamkoľvek do riadka – a import lámp. Čo z toho chcete vidieť, si vyberiete v
[Nastaveniach](#nastavenia).

![Prehľad](images/admin-dashboard.png)

## Hlásenia

Hlásenia vidíte ako **Zoznam** alebo na **Mape**. Na začiatku sú tam iba nevybavené; ostatné ukáže voľba *Stav*. Hľadať môžete
číslo hlásenia, lampu, opis, meno, telefón aj e-mail.

Na mape kliknite na značku. Nad ňou sa otvorí okno s opisom, fotografiami a kontaktom; tlačidlo *Otvoriť a vybaviť* vedie na celé
hlásenie.

![Mapa hlásení](images/admin-reports-map.png)

### Ako vybaviť hlásenie

Hlásenie vás vedie samo: ukazuje, v ktorom kroku je a čo treba urobiť teraz.

1. Pozrite si, čo sa stalo a kde. Ak niečo chýba, zavolajte odosielateľovi.
2. Keď sa do toho pustíte, stlačte **Začať riešiť**. Obyvateľ to uvidí na stránke svojho hlásenia, e-mail mu neodíde.
3. Keď je všetko hotové, stlačte **Označiť ako vyriešené**. Môžete pripísať správu, napríklad „Svietidlo sme vymenili“. Skôr než
   to potvrdíte, vidíte, komu odíde e-mail a čo sa zmení na mape.

Ak hlásenie nie je pre úrad, stlačte **Zamietnuť hlásenie** a napíšte dôvod; obyvateľ si ho prečíta. Neporiadok potom z mapy zmizne.
Ak ste hlásenie uzavreli omylom, pomôže **Otvoriť znova**.

![Hlásenie](images/admin-report.png)

- Čo sa stalo, kde a kontakt vyplnil obyvateľ, preto to zmeniť nemôžete.
- Keď jednu lampu nahlási viac ľudí, stačí vyriešiť jedno hlásenie a zaškrtnúť, že sa majú uzavrieť aj ostatné.
- Keď lampa nemá žiadne nevybavené hlásenie, na mape sama opäť vyzerá ako ostatné.
- **Správu pre obyvateľa** môžete napísať aj inokedy. Pre kolegov je *Interná poznámka* v časti *Ďalšie možnosti*.
- Dolu je *Priebeh*: kto a kedy čo urobil a či e-mail odišiel.

### Čo príde obyvateľovi e-mailom

| Kedy | Čo |
|---|---|
| hneď po odoslaní | že sme hlásenie prijali a budeme ho kontaktovať, a odkaz, cez ktorý hlásenie sleduje |
| po vyriešení | že je vyriešené, a vaša správa, ak ste ju napísali |
| po zamietnutí | že je uzavreté, a váš dôvod |

Ak e-maily neodchádzajú, *Prehľad* vás na to upozorní.

### Čo vidí verejnosť

| Čo | Kto to vidí |
|---|---|
| Druh, miesto, dátum a stav neporiadku a vaša správa k nemu | každý |
| Pri lampe iba to, že je nahlásená | každý, kým sa hlásenie nevybaví |
| Opis a fotografie neporiadku | až keď ich zverejníte |
| Kontakt a interná poznámka | iba administrátori |

**Skôr než zverejníte fotografiu alebo opis, skontrolujte ich.** Nesmú na nich byť tváre, evidenčné čísla áut ani mená. Mená nepíšte
ani do správy pre obyvateľa. Každú fotografiu zverejňujete zvlášť.

### Osobné údaje

Telefón, e-mail, meno, internú poznámku a všetko, čo ste nezverejnili, program po čase sám vymaže. Zákon (GDPR) totiž nedovoľuje
nechávať si kontakty dlhšie, než ich potrebujete. Čas od uzavretia hlásenia zvolíte v [Nastaveniach](#nastavenia); najneskôr sa
údaje vymažú dva roky po odoslaní hlásenia, aj keď ho nikto neuzavrel.

Ak odosielateľ požiada o svoje údaje, najprv si overte, že je to naozaj on, napríklad zavolajte na uložené číslo. V hlásení potom
otvorte *Ďalšie možnosti*:

- **Stiahnuť jeho údaje** – súbor, ktorý mu odovzdáte. Zo svojho počítača ho potom zmažte.
- **Vymazať osobné údaje** – zmizne kontakt, opis aj fotografie. Na mape zostane iba druh, miesto a stav.

Celé hlásenie zmažte, iba ak ide o žart alebo spam. Vymazanie sa nedá vrátiť.

**Export CSV** uloží vybrané hlásenia do tabuľky bez kontaktov a opisov, napríklad pre poslancov.

## Svetelné body

Svetelný bod je lampa: číslo stožiara a súradnice. Čo nie je v zozname, nie je na mape a nedá sa nahlásiť.

- **Pridať lampu:** stlačte *Nová lampa*, na mape kliknite na miesto, kde stojí, a napíšte jej číslo. Súradnice sa doplnia samy. Ak
  značka nestojí presne, kliknite znova. Ak máte súradnice napísané, môžete ich zadať aj ručne.
- **Hľadať** môžete v zozname podľa ktorejkoľvek časti čísla.
- **Upraviť** lampu môžete priamo v zozname alebo po kliknutí na mape, **zmazať** na jej stránke *Detail*. Zmazanie sa nedá vrátiť,
  staré hlásenia lampy však zostanú.
- **Exportovať** zoznam: *Export* a formát CSV, JSON alebo GeoJSON. Ak ste niečo vyhľadali, v súbore bude len to.

Veľa lámp naraz pridá [import](#import-lámp).

## Štatistika

![Štatistika](images/admin-statistics.png)

- **Návštevy stránky** – koľkokrát niekto otvoril stránku pre obyvateľov. Kto príde trikrát, je tu trikrát; kto to bol, program nevie.
- **Prijaté hlásenia** po mesiacoch.
- **Čo ľudia hlásia** – ktorý neporiadok, ktoré poruchy a ktoré lampy sa hlásia najčastejšie a ako dlho trvá vyriešenie. Obdobie si
  zvolíte.

Kliknutím na číslo alebo pruh otvoríte hlásenia, ktoré sú v nich spočítané, kliknutím na lampu jej stránku.

## Nastavenia

| Nastavenie | Pre koho | Čo robí |
|---|---|---|
| Čo ukazuje Prehľad | iba pre vás | zapne a vypne jeho časti, aj počet návštev |
| Čím sa stránky otvoria | iba pre vás | zoznam alebo mapa, zvlášť pre hlásenia a pre svetelné body |
| Formulár pre obyvateľov | pre celý úrad | či musí byť telefón a e-mail vyplnený a mať správny tvar |
| E-maily obyvateľom | pre celý úrad | ukazuje, či odchádzajú, a ak nie, prečo. Zapína ich správca servera |
| Osobné údaje | pre celý úrad | po akom čase od uzavretia hlásenia sa vymaže kontakt: 1 mesiac až 2 roky, odporúčame 1 rok |

## Import lámp

1. Na stránke *Prehľad* vyberte súbor CSV, JSON alebo GeoJSON. Z Excelu ho uložte ako *CSV UTF-8*.
2. Ak program nespozná stĺpce, ukáže vám ich a vyberiete číslo stožiara, šírku a dĺžku.
3. Skontrolujte náhľad. Zatiaľ sa nič nezmenilo.
4. Potvrďte. Import beží na serveri, stránku môžete zavrieť. Výsledok nájdete v *Záznamy → Importy*.

| V náhľade | Znamená |
|---|---|
| Nové | lampa sa pridá |
| Na aktualizáciu | lampa už existuje na inom mieste. Presunie sa, len ak zapnete aktualizáciu |
| Nezmenené | lampa už existuje na tom istom mieste |
| Preskočené | riadok sa opakuje, nemá skutočné číslo alebo lampa stojí viac ako 100 m za hranicou Myslavy |
| Chyby | riadok sa nedá použiť, dôvod je pri ňom. Ostatné riadky to neovplyvní |

Import nikdy nič nemaže. Súbor môže mať najviac 16 MB a 50 000 riadkov.

**Excel a dlhé čísla.** Excel mení dlhé čísla na tvar `1,23E+11`. Pred uložením nastavte stĺpec s číslami ako *Text*.

## Administrátori

Každý administrátor môže pridať ďalšieho. Heslo má aspoň 12 znakov; odovzdajte ho osobne alebo telefonicky, nie e-mailom.

Iba **prvý administrátor** vidí zoznam účtov, mení heslá a maže účty. Kto odíde zo zamestnania, toho účet hneď zmažte. Zmena hesla aj
zmazanie človeka ihneď odhlásia. Zabudnuté heslo prvého administrátora obnoví správca servera.

## Záznamy

| Záložka | Čo v nej je |
|---|---|
| Admin aktivity | prihlásenia, zmeny účtov a nastavení úradu, vymazané hlásenia a osobné údaje |
| Zmeny inventára | kto pridal, upravil alebo zmazal lampu |
| Importy | nahraté súbory a výsledok každého riadku |

## Keď niečo nejde

| Čo vidíte | Čo urobiť |
|---|---|
| Priveľa pokusov o prihlásenie | Počkajte 15 minút |
| Hlásenie medzitým zmenil niekto iný | Načítajte aktuálny stav a zmenu zopakujte |
| Lampa nie je na mape | Skontrolujte jej súradnice. Obnovte stránku s mapou |
| E-maily obyvateľom neodchádzajú | Dôvod je v *Nastaveniach*. Zavolajte správcu servera; čakajúce správy potom odídu samy |
| Obyvateľ nemá svoj odkaz | Je v prvom e-maile, možno medzi nevyžiadanou poštou. Inak sa obnoviť nedá: povedzte mu stav podľa čísla hlásenia alebo telefónu |
| Stránka sa neotvorí vôbec | Zavolajte správcu servera, postup má v [Problems and care](maintenance.md) |
