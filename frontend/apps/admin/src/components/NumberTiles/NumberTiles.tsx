import { Link } from 'react-router-dom';
import { adminPath } from '@admin/config/adminRoutes';
import styles from './NumberTiles.module.css';

export interface NumberTile {
  label: string;
  value: number | string;
  /** The page that shows what the number counts. */
  target?: string;
}

/** The most important numbers of a page in one row. */
export function NumberTiles({ label, tiles }: { label: string; tiles: readonly NumberTile[] }) {
  return (
    <div className={styles.tiles} role="group" aria-label={label}>
      {tiles.map((tile) => {
        const content = (
          <>
            <span>{tile.label}</span>
            <strong>{tile.value.toLocaleString('sk-SK')}</strong>
          </>
        );
        return tile.target ? (
          <Link key={tile.label} to={adminPath(tile.target)} className={styles.tile}>
            {content}
          </Link>
        ) : (
          <div key={tile.label} className={styles.tile}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
