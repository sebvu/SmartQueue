import styles from "./skeleton/skeleton.module.css";

type Props = { rows: number; label: string; block: string };

export default function Skeleton({ rows, label, block }: Props) {
  return (
    <div className={styles["skeleton-group"]} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} aria-hidden="true" className={`skeleton ${block}`} />
      ))}
    </div>
  );
}
