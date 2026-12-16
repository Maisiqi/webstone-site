"use client";

import { useState } from 'react';
import { ArrowUpRight, ChartColumn, Radar, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { rankableMetric, bestValueLabel, canonicalVersion, formatMetric, type Catalog, type Snapshot } from '../lib/results';
import { coverage, orderComparison, trackComparison, type Choices, type ComparisonRow } from '../lib/track-comparison';
import { benchmarkHref } from '../lib/overview';
import { providerColors } from '../lib/presentation';
import type { Language } from '../lib/i18n';
import Insights from './insights';
import MethodSelector, {methodColor} from './method-selector';
import InfoTooltip from './info-tooltip';
import ProductDetails from './product-details';
import MethodLabel from './method-label';
import {EvaluationOrigin} from './evaluation-source';
import ResultsTable, {type TableColumn} from './results-table';
import { EvaluationReports } from './home';

type Props = {catalog:Catalog; snapshots:Snapshot[]; trackId:string; layer:string; onLayer:(layer:string)=>void; t:(text:string)=>string; language:Language};

export default function TrackResults({catalog,snapshots,trackId,layer,onLayer,t,language}:Props) {
  const [choices,setChoices]=useState<Choices>({});
  const comparison = trackComparison(catalog,snapshots,trackId,layer,choices);
  const [sort,setSort] = useState<{id:string;direction:'asc'|'desc'}|null>(null);
  const [completeOnly,setCompleteOnly] = useState(false);
  const [chartView,setChartView] = useState('benchmarks');
  const [hidden,setHidden]=useState<string[]>([]);
  const [selected,setSelected] = useState<string|null>(null);
  if (!comparison) return <p>{t('No results for this benchmark')}</p>;
  const {columns,rows,profile} = comparison;
  const sortColumn=columns.find(column=>column.info.id===sort?.id) ?? columns[0];
  const direction=sort?.direction ?? sortColumn.metric.direction;
  const ordered=orderComparison(rows.filter(row=>!completeOnly||coverage(row,columns)===columns.length),sortColumn,direction);
  const chartColumns = columns.filter(col => rankableMetric(col.benchmark??{}));
  const canRadar=chartColumns.filter(col=>rows.some(row=>coverage(row,[col])>0)).length>=3;
  const comparableRows=ordered.filter(row=>coverage(row,chartColumns)>0);
  const chartRows=comparableRows.filter(row=>!hidden.includes(row.id));
  const colorMap=Object.fromEntries([...rows].sort((a,b)=>a.id.localeCompare(b.id)).map((row,index)=>[row.id,methodColor(index)]));
  const product=rows.find(row=>row.id===selected);
  const snapshotsForTrack=snapshots.filter(snapshot=>snapshot.benchmarks.some(b=>columns.some(c=>c.info.id===b.id)));
  return <>
    {trackId==='websearch' && <div className="results-controls"><div className="column-views layer-control" role="group" aria-label={t('Output layer')}>
      {['L1','L2','L3'].map((value,index)=><button key={value} aria-pressed={layer===value} onClick={()=>{setSort(null);onLayer(value);}}>{t(['L1 · Search results','L2 · Supplemental text','L3 · Generated answers'][index])}</button>)}
    </div></div>}
    <ResultsTable caption={`${comparison.track.name} ${t('Overview')}`} rows={ordered} columns={columns.map((col):TableColumn<ComparisonRow>=>({
      id:`benchmark:${col.info.id}`,label:col.info.name.replace(/^LexBench /,''),direction:col.metric.direction,value:row=>row.results[col.info.id]?.provider.scores[col.metric.id],rankable:rankableMetric(col.benchmark??{}),
      highlight:rankableMetric(col.benchmark??{}),winnerLabel:t(bestValueLabel(col.benchmark??{},col.metric.direction,col.metric)),
      details:<InfoTooltip label={`${col.info.name} · ${col.snapshot?canonicalVersion(col.snapshot.version):t('No published results')}`} description={t(col.metric.description??'')} sources={[{label:t('Evaluation report'),url:col.benchmark?.reportUrl??col.info.reportUrl}]} sourcesLabel={t('Reports')} detailsLabel={t('details')}/>,
      after:<a className="overview-benchmark-link" href={`${benchmarkHref(col.info.id)}${col.snapshot?'&version='+canonicalVersion(col.snapshot.version):''}`}><span>{t(col.metric.label)}</span><ArrowUpRight size={11} aria-hidden="true"/></a>,
      render:row=>{
        const cell=row.results[col.info.id],value=cell?.provider.scores[col.metric.id];
        if(typeof value!=='number')return '—';
        const name=cell.provider.name;
        const config=(name.startsWith(row.name+' ')?name.slice(row.name.length).replace(/^[ ·+/]+/,''):name).split(' · ').map(t).join(' · ');
        return <>
          <a href={`${benchmarkHref(col.info.id)}&version=${canonicalVersion(col.snapshot!.version)}&metric=${col.metric.id}`} title={name} aria-label={`${name} · ${formatMetric(value,col.metric.unit,col.metric.decimals)}`}>{formatMetric(value,col.metric.unit,col.metric.decimals)}</a>
          {cell.variants.length>1?<button className="config-choice" aria-haspopup="dialog" onClick={()=>setSelected(row.id)} aria-label={`${row.name} · ${col.info.name} · ${t('Configuration')} · ${name}`}><SlidersHorizontal size={12}/>{name===row.name?t('Default'):config} ({cell.variants.length})</button>
            :name!==row.name&&<small className="measured-configuration">{config}</small>}
          <EvaluationOrigin resultId={col.snapshot?.id} providerId={cell.provider.id} t={t}/>
        </>;
      },
    }))} sortId={`benchmark:${sortColumn.info.id}`} direction={direction} onSort={(id,direction)=>setSort({id:id.slice('benchmark:'.length),direction})} identity={`${trackId}:${layer}`} overview t={t} tie={(a,b)=>a.name.localeCompare(b.name)}
      empty={t(completeOnly?'No products have results for every benchmark.':'No published results')}
      toolbar={<><span className="table-summary">{ordered.length} {t(ordered.length===1?'product':'products')} · {columns.length} {t(columns.length===1?'benchmark':'benchmarks')}</span>
        <div className="column-views" role="group" aria-label={t('Result coverage')}>
          <button aria-pressed={!completeOnly} onClick={()=>setCompleteOnly(false)}>{t('All products')}</button>
          <button aria-pressed={completeOnly} onClick={()=>setCompleteOnly(true)}>{t('All benchmarks')}</button>
        </div></>}
      method={row=><button className="provider-name product-open method-open" aria-label={`${row.name} · ${t('Tested configurations')}`} aria-haspopup="dialog" onClick={()=>setSelected(row.id)}>
        <span className="provider-mark" style={{'--provider-color':providerColors[row.id]??'#64748b'} as React.CSSProperties} aria-hidden="true">{row.name[0]}</span>
        <MethodLabel name={row.name} t={t}><small className="method-coverage">{coverage(row,columns)}/{columns.length} {t(columns.length===1?'benchmark':'benchmarks')}</small></MethodLabel>
        <ChevronRight size={14} aria-hidden="true"/>
      </button>}
    />
    {chartColumns.length > 0 && <section id="charts" className="overview-comparisons" aria-label={t('Results comparison')}>
      <div className="column-views overview-chart-controls" role="group" aria-label={t('Chart view')}>
        <button aria-pressed={chartView==='benchmarks'} onClick={()=>setChartView('benchmarks')}><ChartColumn size={15}/>{t('Bar charts')}</button>
        {canRadar&&<button aria-pressed={chartView==='radar'} onClick={()=>setChartView('radar')}><Radar size={15}/>{t('Radar')}</button>}
      </div>
      {chartView==='radar'&&canRadar ? <>
        <p className="radar-scope">{t('Choose at least three benchmarks. Only products with scores for all selected benchmarks appear.')}</p>
        {!comparableRows.length?<p role="status">{t('No products have results for every benchmark.')}</p>:
          <Insights benchmark={{...profile,providers:comparableRows.map(row=>profile.providers.find(p=>p.id===row.id)!),providerCount:comparableRows.length}}
            t={t} caption="" preserveOrder productRadar colors={colorMap} hiddenMethods={hidden} onHiddenChange={setHidden}/>}
      </>
        : <div className="overview-chart-layout"><MethodSelector products providers={comparableRows} hidden={hidden} onChange={setHidden} t={t} colors={colorMap} coverage={Object.fromEntries(comparableRows.map(row=>[row.id,`${coverage(row,chartColumns)}/${chartColumns.length}`]))}/><div className="benchmark-comparisons">{chartColumns.map(col=>{
          const providers=chartRows.flatMap(row=>{const measured=row.results[col.info.id];return typeof measured?.provider.scores[col.metric.id]==='number'?[{...measured.provider,id:row.id,name:row.name}]:[];});
          const benchmark={...profile,comparisonMode:col.benchmark?.comparisonMode,rankable:col.benchmark?.rankable,id:col.info.id,name:col.info.name,metrics:[col.metric],keyMetricIds:[col.metric.id],primaryMetric:col.metric.id,categories:[],providers,providerCount:providers.length};
          return <div key={col.info.id}>{providers.length ? <Insights benchmark={benchmark} t={t} heading={col.info.name.replace(/^LexBench /,'')} caption="" preserveOrder hideLegend colors={colorMap}/>:<p>{col.info.name}: {t(col.benchmark?.providers.length ? 'Select a product to show its results.' : 'No published results')}</p>}</div>;
        })}</div></div>}
    </section>}
    {product&&<ProductDetails row={product} catalog={catalog} t={t} onClose={()=>setSelected(null)}
      onChoose={(benchmark,provider)=>setChoices(previous=>({...previous,[benchmark]:{...previous[benchmark],[product.id]:provider}}))}/>}
    <EvaluationReports catalog={catalog} snapshots={snapshotsForTrack} t={t} language={language}/>
  </>;
}
