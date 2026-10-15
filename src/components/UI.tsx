import { type ReactNode } from "react";
export const Badge = ({ children }: { children: ReactNode }) => (
  <span
    className={`badge ${/atras|vencid/i.test(String(children)) ? "bad" : /aten|parcial|pendent/i.test(String(children)) ? "warn" : /conclu|prazo|pago|recebid|entregue|aprovad/i.test(String(children)) ? "good" : ""}`}
  >
    {children}
  </span>
);
export function Progress({
  value,
  planned,
}: {
  value: number;
  planned?: number;
}) {
  return (
    <div className="progress-wrap">
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Percentual executado"
      >
        <i style={{ width: `${Math.min(100, value)}%` }} />
        {planned !== undefined && (
          <b
            style={{ left: `${Math.min(99, planned)}%` }}
            title={`Planejado ${planned.toFixed(1)}%`}
          />
        )}
      </div>
      <span>{value.toFixed(1)}%</span>
    </div>
  );
}
export const Metric = ({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: string;
}) => (
  <article className="metric">
    <span>{label}</span>
    <strong>{value}</strong>
    {detail && <small>{detail}</small>}
  </article>
);
export const Empty = () => (
  <div className="empty">
    <h3>Nenhum registro encontrado</h3>
    <p>Cadastre o primeiro item ou ajuste os filtros para continuar.</p>
  </div>
);
