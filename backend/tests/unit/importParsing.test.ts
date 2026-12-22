import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseImportSource } from '../support/streetLightsImport.js';

describe('import source parser', () => {
  it.each(['csv', 'json', 'geojson'])('reads the published %s example', (format) => {
    const name = `street-lights.example.${format}`;
    const example = readFileSync(new URL(`../../../database/import-examples/${name}`, import.meta.url));
    const rows = parseImportSource(example, 'application/octet-stream', name);
    expect(rows.map((row) => row.errorCode)).toEqual([undefined, undefined, undefined]);
    expect(rows.map((row) => row.inventoryNumber)).toEqual(['VO-001', 'VO-002', 'VO-003']);
  });

  it('reads only id and coordinates; extra legacy columns are ignored, not errors', () => {
    const rows = parseImportSource(
      Buffer.from(
        'inventory_number,latitude,longitude,address,external_id,district,lamp_type,status\r\n" LP-1 ",48.7105,21.1955,"Main, ""East""\r\nSecond",EXT-9,D1,LED,broken',
      ),
      'text/csv',
      'points.csv',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rowIndex: 1, inventoryNumber: 'LP-1' });
    expect(rows[0].errorCode).toBeUndefined();
    expect(rows[0].payload).toEqual({ inventory_number: 'LP-1', latitude: 48.7105, longitude: 21.1955 });
  });

  it('keeps a text pole id with a comma and spaces intact', () => {
    const rows = parseImportSource(
      Buffer.from('inventory_number,latitude,longitude\n"SOL 001, Aténska",48.71379336,21.19631239\n'),
      'text/csv',
      'points.csv',
    );
    expect(rows[0].inventoryNumber).toBe('SOL 001, Aténska');
    expect(rows[0].payload?.inventory_number).toBe('SOL 001, Aténska');
  });

  it('keeps malformed source records as row failures instead of filtering them out', () => {
    const rows = parseImportSource(
      Buffer.from('inventory_number,latitude,longitude\nLP-1,48.7105,21.1955\n,48.711,21.196\nLP-3,not-lat,21.1965'),
      'text/csv',
      'points.csv',
    );
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.rowIndex)).toEqual([1, 2, 3]);
    expect(rows.map((row) => row.errorCode)).toEqual([undefined, 'missing_inventory_number', 'invalid_coordinates']);
  });

  it('retains single-field hash records as malformed rows and preserves later source row numbers', () => {
    const rows = parseImportSource(
      Buffer.from(
        'inventory_number,latitude,longitude\n#something\n"#ordinary-value",48.711,21.196\nLP-AFTER-HASH,48.7115,21.1965',
      ),
      'text/csv',
      'hash-records.csv',
    );

    expect(rows.map((row) => row.rowIndex)).toEqual([1, 2, 3]);
    expect(rows[0]).toMatchObject({
      inventoryNumber: '',
      payload: null,
      errorCode: 'malformed_record',
    });
    expect(rows[1]).toMatchObject({ rowIndex: 2, inventoryNumber: '#ordinary-value' });
    expect(rows[1].payload?.inventory_number).toBe('#ordinary-value');
    expect(rows[2]).toMatchObject({ rowIndex: 3, inventoryNumber: 'LP-AFTER-HASH' });
  });

  it('requires inventory_number in JSON and ignores other properties', () => {
    const rows = parseImportSource(
      Buffer.from(
        JSON.stringify([
          {
            inventory_number: 'LP-2',
            external_id: 'EXT-2',
            lat: 48.711,
            lon: 21.196,
            lampType: 'LED',
            status: 'nonsense',
          },
          { external_id: 'EXT-ONLY', lat: 48.7115, lon: 21.1965 },
        ]),
      ),
      'application/json',
      'points.json',
    );
    expect(rows[0].payload).toEqual({ inventory_number: 'LP-2', latitude: 48.711, longitude: 21.196 });
    expect(rows[1]).toMatchObject({ errorCode: 'missing_inventory_number' });
  });

  it('reads GeoJSON Point coordinates as longitude then latitude', () => {
    const rows = parseImportSource(
      Buffer.from(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [21.1965, 48.7115] },
              properties: { inventoryNumber: 'LP-3', external_id: 'LEGACY-3', address: '' },
            },
          ],
        }),
      ),
      'application/geo+json',
      'points.geojson',
    );
    expect(rows[0].payload).toEqual({ inventory_number: 'LP-3', latitude: 48.7115, longitude: 21.1965 });
  });
  describe('GISPLAN export', () => {
    const header = 'ogc_fid_01;cislo___04;popis___08;stav_ti_34;LAT;LON';
    const gisplan = (...rows: string[]) => Buffer.from(`\uFEFF${[header, ...rows].join('\r\n')}\r\n`, 'utf8');

    it('is recognised by its header and read with semicolons, decimal commas and no extra columns', () => {
      const rows = parseImportSource(gisplan('1;20557;stĺp;1;48,7137155;21,196339'), 'text/csv', 'pasport.csv');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ rowIndex: 1, inventoryNumber: '20557' });
      expect(rows[0].payload).toEqual({ inventory_number: '20557', latitude: 48.7137155, longitude: 21.196339 });
    });

    it('skips placeholder ids and explains bad coordinates in Slovak', () => {
      const rows = parseImportSource(
        gisplan('1;ID;x;0;48,7135;21,196', '2;20558;x;0;abc;21,196', '3;20559;x;0;48,714;21,1965'),
        'text/csv',
        'pasport.csv',
      );
      expect(rows.map((row) => row.errorCode)).toEqual(['placeholder_id', 'invalid_coordinates', undefined]);
      expect(rows[0].message).toMatch(/Zástupné/);
      expect(rows[0].skip).toBe(true);
      expect(rows[1].message).toBe('Neplatná zemepisná šírka „abc“');
      expect(rows[2].payload).toEqual({ inventory_number: '20559', latitude: 48.714, longitude: 21.1965 });
    });

    it('keeps repeated ids so the preview can classify them', () => {
      const rows = parseImportSource(
        gisplan('1;20557;x;0;48,7135;21,196', '2;20557;x;0;48,7135;21,196'),
        'text/csv',
        'p.csv',
      );
      expect(rows.map((row) => row.inventoryNumber)).toEqual(['20557', '20557']);
    });
  });

  it('reports a CSV without the required columns in Slovak', () => {
    expect(() => parseImportSource(Buffer.from('a,b\n1,2\n'), 'text/csv', 'x.csv')).toThrow(/nepodarilo rozpoznať/);
  });
});
