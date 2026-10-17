import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
const colors = ["#d62828", "#17191f", "#448a73", "#d5a344"];
export default function Chart({
  title,
  data,
  series,
  type = "bar",
  percent = false,
}: {
  title: string;
  data: Record<string, string | number | null>[];
  series: string[];
  type?: string;
  percent?: boolean;
}) {
  return (
    <section className="panel chart">
      <div className="panel-title">
        <h3>{title}</h3>
        <span className="muted">
          {type === "pie" ? "quantidade" : percent ? "%" : "R$"}
        </span>
      </div>
      <div className="chart-canvas">
        <ResponsiveContainer width="100%" height="100%">
          {type === "pie" ? (
            <PieChart>
              <Pie
                isAnimationActive={false}
                data={data}
                dataKey={series[0]}
                nameKey="name"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={4}
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={colors[i % 4]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          ) : type === "line" ? (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} minTickGap={24} />
              <YAxis tick={{ fontSize: 11 }} width={48} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {series.map((s, i) => (
                <Line
                  isAnimationActive={false}
                  key={s}
                  type="monotone"
                  dataKey={s}
                  stroke={colors[i % 4]}
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={48} />
              <Tooltip cursor={{ fill: "#f3f4f6" }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {series.map((s, i) => (
                <Bar
                  isAnimationActive={false}
                  key={s}
                  dataKey={s}
                  fill={colors[i % 4]}
                  radius={[3, 3, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <details className="chart-details">
        <summary>Consultar dados em tabela</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Referência</th>
                {series.map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i}>
                  <td>{d.name}</td>
                  {series.map((s) => (
                    <td key={s}>
                      {Number(d[s] || 0).toLocaleString("pt-BR", {
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
