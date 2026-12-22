# Príručka administrátora

Administrácia je na vlastnej adrese, inej ako mapa pre obyvateľov. Prihlásite sa menom a heslom, ktoré vám vytvoril iný
administrátor. Prihlásenie platí 30 dní; na cudzom počítači sa preto vždy odhláste.

> **O novom hlásení program neposiela e-mail.** Dohodnite sa, kto a ako často sa do administrácie pozrie.

## Prehľad

Hore sú počty: nové hlásenia, tie, ktoré sa riešia, a koľko ich prišlo za mesiac. Kliknutím na číslo ich otvoríte. Pod nimi sú
posledné hlásenia, import lámp a doba uchovávania osobných údajov.

![Prehľad](images/admin-dashboard.png)

## Hlásenia

Stránka má tri pohľady: **Zoznam**, **Mapa** a **Podľa lámp** (ktoré lampy ľudia hlásia najčastejšie). Na začiatku vidíte iba
nevybavené hlásenia; ostatné ukáže voľba *Stav*. Hľadať môžete číslo hlásenia, lampu, opis, meno, telefón aj e-mail.

![Mapa hlásení](images/admin-reports-map.png)

### Ako vybaviť hlásenie

1. Otvorte ho. Vidíte miesto, opis, fotografie a kontakt na odosielateľa.
2. Zmeňte **Stav** na *Rieši sa*. Odosielateľ to uvidí cez svoj odkaz, ostatní na mape.
3. Ak chcete, napíšte **Vyjadrenie úradu**. Je verejné, nepíšte doň mená. Pre kolegov je **Interná poznámka**.
4. Po vyriešení nastavte *Vyriešené*. Ak hlásenie nie je oprávnené, nastavte *Zamietnuté*; z mapy zmizne.
5. Zmeny uložte. Pod hlásením zostane zapísané, kto a kedy čo zmenil.

![Hlásenie](images/admin-report.png)

### Čo vidí verejnosť

| Čo | Kto to vidí |
|---|---|
| Druh, miesto, dátum a stav neporiadku | každý, hneď po odoslaní |
| Pri lampe iba to, že je nahlásená | každý, kým sa hlásenie nevybaví |
| Opis a fotografie | až keď ich zverejníte |
| Kontakt a interná poznámka | iba administrátori |

**Skôr než zverejníte fotografiu alebo opis, skontrolujte ich.** Nesmú na nich byť tváre, evidenčné čísla áut ani mená. Každú
fotografiu zverejňujete zvlášť.

### Osobné údaje

Kontakt, internú poznámku a všetko, čo ste nezverejnili, program sám vymaže po určenom čase od uzavretia hlásenia. Na začiatku je to
180 dní, na stránke *Prehľad* môžete zvoliť 30 až 365. Najneskôr dva roky po odoslaní sa údaje vymažú, aj keď hlásenie nikto
neuzavrel.

Ak odosielateľ požiada o svoje údaje, najprv si overte, že je to naozaj on, napríklad zavolajte na uložené číslo. V hlásení potom
použite:

- **Stiahnuť jeho údaje** – súbor, ktorý mu odovzdáte. Zo svojho počítača ho potom zmažte.
- **Vymazať osobné údaje** – zmizne kontakt, opis aj fotografie. Na mape zostane iba druh, miesto a stav.

Celé hlásenie zmažte, iba ak ide o žart alebo spam. Vymazanie sa nedá vrátiť.

**Export CSV** uloží vybrané hlásenia do tabuľky bez kontaktov a opisov, napríklad pre poslancov alebo na štatistiku.

## Svetelné body

Svetelný bod je lampa: číslo stožiara a súradnice. Čo nie je v zozname, nie je na mape a nedá sa nahlásiť.

- **Hľadať** môžete podľa ktorejkoľvek časti čísla.
- **Pridať** jednu lampu: *Nový svetelný bod*. Súradnice zapíšte v stupňoch, napríklad 48,7125 a 21,1985, alebo miesto ukážte na mape.
- **Upraviť** lampu môžete priamo v zozname, **zmazať** na jej stránke *Detail*. Zmazanie sa nedá vrátiť, staré hlásenia lampy však zostanú.
- **Exportovať** zoznam: *Export* a formát CSV, JSON alebo GeoJSON. Ak ste niečo vyhľadali, v súbore bude len to.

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
| Preskočené | riadok sa opakuje alebo nemá skutočné číslo |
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
| Admin aktivity | prihlásenia, zmeny účtov a nastavení, vymazané hlásenia a osobné údaje |
| Zmeny inventára | kto pridal, upravil alebo zmazal lampu |
| Importy | nahraté súbory a výsledok každého riadku |

## Keď niečo nejde

| Čo vidíte | Čo urobiť |
|---|---|
| Priveľa pokusov o prihlásenie | Počkajte 15 minút |
| Hlásenie medzitým zmenil niekto iný | Načítajte aktuálny stav a zmenu zopakujte |
| Lampa nie je na mape | Skontrolujte jej súradnice. Obnovte stránku s mapou |
| Obyvateľ stratil svoj odkaz | Odkaz sa nedá obnoviť. Povedzte mu stav hlásenia podľa jeho čísla alebo telefónu |
| Stránka sa neotvorí vôbec | Zavolajte správcu servera, postup má v [Problems and care](maintenance.md) |
