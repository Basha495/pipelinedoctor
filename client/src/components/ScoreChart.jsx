import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatDate } from '../format.js';

const INK = '#14233a';
const SOFT_INK = '#4a5b72';
const LINE = '#c5d1dd';
const PAPER = '#f5f8fb';

const text = { fill: SOFT_INK, fontSize: 13 };
const border = { stroke: SOFT_INK, strokeWidth: 1.5, strokeDasharray: '5 4' }; // between two grades

const shortDate = (value) => formatDate(value).replace(/ \d{4}/, ''); // "25 Dec, 09:05"

// `scans` have a score, oldest first. The table below the chart has the same scores as text.
export default function ScoreChart({ scans }) {
  const scores = scans.map((scan) => scan.score).join(', ');
  return (
    <div className="chart" role="img" aria-label={`Score over time, oldest first: ${scores}`}>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={scans} margin={{ top: 12, right: 12, bottom: 4, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke={LINE} />
          <XAxis
            dataKey="startedAt"
            tickFormatter={shortDate}
            tick={text}
            tickLine={false}
            stroke={LINE}
            padding={{ left: 40, right: 40 }}
            minTickGap={24}
          />
          <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tick={text} tickLine={false} axisLine={false} width={36} />
          <ReferenceLine y={80} {...border} />
          <ReferenceLine y={60} {...border} />
          <Tooltip
            labelFormatter={formatDate}
            formatter={(score, name, point) => [`${score} of 100, ${point.payload.grade}`, 'Score']}
            contentStyle={{ borderColor: LINE, borderRadius: 4, color: INK }}
            itemStyle={{ color: INK }}
          />
          <Line
            dataKey="score"
            stroke={INK}
            strokeWidth={2}
            dot={{ r: 5, fill: INK, stroke: PAPER, strokeWidth: 2 }}
            activeDot={{ r: 7, fill: INK, stroke: PAPER, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
