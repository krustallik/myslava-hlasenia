import type { MarkerLook } from '@shared/map/useMarkers';
import styles from './MapPage.module.css';

export function Legend({ items }: { items: Array<[MarkerLook, name: string]> }) {
  return (
    <ul className={styles.legend}>
      {items.map(([look, name]) => (
        <li key={look} data-look={look}>
          {name}
        </li>
      ))}
    </ul>
  );
}
