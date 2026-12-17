"use client";

import { useId, useState } from "react";
import ChartSwitch, {type ChartView} from "./chart-switch";
import MethodSelector, { methodColor } from "./method-selector";
import MetricSelector from "./metric-selector";
import { qualityMetrics } from "../lib/comparisons";
import { radarAxes } from "../lib/radar";
import { sortProviders, type Benchmark, type Provider } from "../lib/results";

type Props = { benchmark: Benchmark; t: (text:string)=>string; overview?: boolean; colors?: Record<string,string> };
const radius = 123;

export default function Insights({benchmark,t,overview,colors}: Props) {
  const [preferred,setPreferred]=useState<ChartView>("radar");
  const [hidden,setHidden]=useState<string[]>([]);
  const sectionId=useId();
  const [selectedMetrics, setSelectedMetrics] = useState<string[] | null>(null);
  const descriptionId = useId();
  const allAxes = radarAxes(benchmark);
  const defaultAxisCount = allAxes.filter(axis => axis.defaultSelected).length;
  const qualityIds = new Set(qualityMetrics(benchmark).map(metric => metric.id));
  const availableAxes = allAxes.filter(axis => defaultAxisCount >= 3 || qualityIds.has(axis.id) || axis.id.startsWith("category:")).map(axis => ({...axis,label:axis.label.split(" · ").map(t).join(" · ")}));
  const defaultIds = availableAxes.filter(axis => axis.defaultSelected).map(axis => axis.id);
  const selectedIds = selectedMetrics?.filter(id=>availableAxes.some(axis=>axis.id===id)) ?? defaultIds;
  const axes = availableAxes.filter(axis => selectedIds.includes(axis.id));
  const primary = benchmark.metrics.find(metric => metric.id === benchmark.primaryMetric);
  if (!primary || !benchmark.providers.length || availableAxes.length === 0) return null;

  const ordered = overview ? benchmark.providers : sortProviders(benchmark.providers, primary.id, primary.direction);
  const rows = ordered.map(provider=>({provider,values:axes.map(axis=>axis.value(provider))}));
  const name = (provider: Provider) => provider.name.split(" · ").map(t).join(" · ");
  const palette = colors ?? Object.fromEntries(rows.map(({provider},i)=>[provider.id,methodColor(i)]));

  // A narrow matrix has more participants than metrics. Rotate it instead of adding unrelated scores.
  const transpose = availableAxes.length<3;
  const visibleRows = rows.filter(({provider})=>!hidden.includes(provider.id));
  const spokes = visibleRows.filter(row=>row.values.some(value=>value!==null));
  const canRadar = !transpose || spokes.length>=3;
  const radar = preferred==="radar" && canRadar && (transpose || axes.length>=3);
  const completeOnly = overview && radar && !transpose;
  const providers = completeOnly ? rows.filter(row=>row.values.every(value=>value!==null)) : rows;
  const visible = providers.filter(({provider})=>!hidden.includes(provider.id));
  const labels = transpose ? spokes.map(({provider})=>({id:provider.id,label:name(provider)})) : axes;
  const numbered = radar && transpose && labels.some(axis=>axis.label.length>16);
  const numbers = numbered ? Object.fromEntries(rows.map(({provider},i)=>[provider.id,i+1])) : undefined;
  const series = transpose ? axes.map((axis,i)=>({
    id:axis.id, color:methodColor(i), values:spokes.map(row=>row.values[i]),
    label:[axis.label,...spokes.map(({provider})=>name(provider)+": "+axis.display(provider))].join(" · "),
  })) : visible.map(({provider,values})=>({
    id:provider.id, color:palette[provider.id], values,
    label:[name(provider),...axes.map(axis=>axis.label+": "+axis.display(provider))].join(" · "),
  }));

  function point(index: number, distance: number) {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / labels.length;
    return [Math.cos(angle) * distance, Math.sin(angle) * distance];
  }
  const ring = (level: number) => labels.map((_, index) => point(index, radius * level).join(",")).join(" ");
  let status;
  if (completeOnly && !providers.length) status = t("No products have scores for all selected dimensions.");
  else if (!visible.length) status = t(overview ? "Select a product to show its results." : "Select a method to show its results.");

  function renderChart() {
    if (radar) return (<svg viewBox="-285 -173 570 346" role="img" aria-label={t("Capability profile")} aria-describedby={descriptionId}>
          <desc id={descriptionId}>{series.map(item=>item.label).join(". ")}</desc>
          {[.25, .5, .75, 1].map(level => <g key={level}>
            <polygon points={ring(level)} className="radar-grid" />
            <text x="5" y={-radius * level + 12} className="radar-tick">{level * 100}</text>
          </g>)}
          {labels.map((axis, index) => {
            const [x, y] = point(index, radius);
            const [labelX, labelY] = point(index, radius + 25);
            const text = numbers ? "#"+numbers[axis.id]+" "+(axis.label.length>10 ? axis.label.slice(0,9)+"…" : axis.label) : axis.label;
            const words = text.split(" ");
            const split = Math.ceil(words.length / 2);
            const lines = words.length > 1 && text.length > 14
              ? [words.slice(0, split).join(" "), words.slice(split).join(" ")] : [text];
            let anchor: "middle" | "start" | "end" = "middle";
            if (labelX > 10) anchor = "start";
            if (labelX < -10) anchor = "end";
            return <g key={axis.id}>
              <line x1="0" y1="0" x2={x} y2={y} className="radar-axis" />
              <title>{axis.label}</title>
              <text x={labelX} y={labelY} textAnchor={anchor} className="radar-label">
                {lines.map((line, i) => <tspan key={i} x={labelX} dy={i === 0 ? 0 : 14}>{line}</tspan>)}
              </text>
            </g>;
          })}
          {series.map(({id,color,label,values}) => {
            const locations = values.map((value, i) => value && point(i, value[0] * radius));
            const isExact = values.map(value => value !== null && value[0] === value[1]);
            const complete = isExact.every(Boolean);
            return <g key={id} className="radar-series" style={{ color }}
              tabIndex={0} aria-label={label}>
              <title>{label}</title>
              {complete && values.length >= 3 && <polygon className="radar-shape" points={locations.join(" ")} />}
              {locations.map((location, i) => {
                if (!location) return null;
                const nextIndex = (i + 1) % locations.length;
                const next = locations[nextIndex];
                const [x, y] = location;
                const bounds = values[i]!;
                const [upperX, upperY] = point(i, bounds[1] * radius);
                return <g key={labels[i].id}>
                  {!complete && isExact[i] && isExact[nextIndex] && next && <line className="radar-edge" x1={x} y1={y} x2={next[0]} y2={next[1]} />}
                  {bounds[0] !== bounds[1] && <>
                    <line className="radar-range" x1={x} y1={y} x2={upperX} y2={upperY} />
                    <circle className="radar-dot" cx={upperX} cy={upperY} r="2.5" />
                  </>}
                  <circle className="radar-dot" cx={x} cy={y} r="2.5" />
                </g>;
              })}
            </g>;
          })}
        </svg>);
    if (axes.length > 0) return (<div className="quality-comparison" role="group" aria-label={t("Results comparison")}>
          {axes.map(axis => <section key={axis.id} aria-label={axis.label}>
            <h3>{axis.label}</h3>
            <div className="quality-scale" aria-hidden="true"><span/><span className="quality-ticks"><span>0</span><span>50</span><span>100</span></span><span/></div>
            {visible.map(({provider}) => {
              const value = axis.value(provider);
              if (overview && value===null) return null;
              return <div className="quality-series" key={provider.id} style={{color: palette[provider.id]}}>
                <span>{name(provider)}</span><div className="quality-bar"><i style={{width: `${Math.max(0,Math.min(1,value?.[0] ?? 0))*100}%`}} /></div><strong>{axis.display(provider)}</strong>
              </div>;
            })}
          </section>)}
        </div>);
    return <p className="chart-empty" role="status">{t("Select at least one metric.")}</p>;
  }

  const title = t(overview ? "Results comparison" : "Capability profile");
  const coverage = overview ? Object.fromEntries(rows.map(({provider,values})=>
    [provider.id,values.filter(v=>v!==null).length+"/"+axes.length])) : undefined;
  return <section id="charts" className={overview?"insights-section overview-comparisons":"insights-section"} aria-labelledby={sectionId}>
    <ChartSwitch view={radar?"radar":"bars"} canRadar={canRadar} t={t}
      onChange={view=>{
        if (view==="radar" && !transpose && axes.length<3) {
          const ids=new Set([...selectedIds,...defaultIds]);
          for(const axis of availableAxes) {
            if(ids.size>=3) break;
            ids.add(axis.id);
          }
          setSelectedMetrics([...ids]);
        }
        setPreferred(view);
      }}/>
    <div className="radar-heading">
      <h2 id={sectionId}>{title}</h2>
      {(!overview || availableAxes.length>=3) && <MetricSelector label={overview?"Benchmarks":"Chart metrics"} options={availableAxes} selectedIds={selectedIds}
        requiredIds={overview && selectedIds.length<=3 ? selectedIds : []} defaultIds={defaultIds} onChange={setSelectedMetrics} t={t} />}
    </div>
    <div className="radar-layout">
    <MethodSelector products={overview} providers={providers.map(item=>item.provider)} hidden={hidden} onChange={setHidden} t={t}
      numbers={numbers} colors={radar && transpose ? Object.fromEntries(rows.map(row=>[row.provider.id,"#365b43"])) : palette} coverage={coverage}/>
    <figure className="radar-figure">
      {radar && transpose && <div className="series-key">{axes.map((axis,i)=>
        <span key={axis.id} style={{color:methodColor(i)}}>{axis.label}</span>)}</div>}
      <div className="radar-scroll" tabIndex={0} role="region" aria-label={t("Capability profile")}>
        {renderChart()}
      </div>
      {status && <p role="status">{status}</p>}
      <figcaption>{completeOnly ? t("Choose at least three benchmarks. Only products with scores for all selected benchmarks appear.")
        : t(overview || defaultAxisCount<3 ? "Quality score (% of maximum)" : "Quality and category axes show a share of the maximum. Lower latency, memory and measured cost plot farther out when reported.")}</figcaption>
    </figure>
    </div>
  </section>;
}
