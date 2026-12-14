import {useEffect,useState} from 'react';
interface Photo {url:string;title:string;credit:string;sourceUrl:string;kind:'radar'|'photo'}
export function AsteroidImage({designation,name}:{designation?:string;name?:string}){
 const [image,setImage]=useState<Photo|null>(null),[status,setStatus]=useState('idle'),[loaded,setLoaded]=useState(false);
 useEffect(()=>{setImage(null);setLoaded(false);if(!designation){setStatus('idle');return;}const controller=new AbortController();setStatus('loading');fetch('/api/asteroid-image?'+new URLSearchParams({des:designation,name:name||''}),{signal:controller.signal}).then(async r=>{if(!r.ok)throw new Error();return r.json();}).then(b=>{if(!controller.signal.aborted){setImage(b.image);setStatus(b.status);}}).catch(()=>{if(!controller.signal.aborted)setStatus('unavailable');});return()=>controller.abort();},[designation,name]);
 return <figure className="asteroid-media">
  {image&&<img className={'asteroid-photo'+(loaded?' loaded':'')} src={image.url} alt={`${image.kind==='radar'?'Радиолокационный снимок':'Фотография'} астероида ${name||designation}: ${image.title}`} referrerPolicy="no-referrer" onLoad={()=>setLoaded(true)} onError={()=>{setImage(null);setLoaded(false);setStatus('unavailable');}}/>}
  {!loaded&&<div className="asteroid-art" aria-hidden="true"><div/></div>}
  <figcaption>{image&&loaded?<><b>{image.kind==='radar'?'Радиолокационный снимок':'Реальная фотография'}</b><a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.credit} · Источник</a></>:<><b>Условная иллюстрация</b><span>{status==='loading'?'Ищем снимок NASA…':status==='unavailable'?'Снимок недоступен':image?'Загрузка снимка…':designation?'Подтверждённый снимок не найден':'Не изображает конкретный астероид'}</span></>}</figcaption>
 </figure>;
}
