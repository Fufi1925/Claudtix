"use client";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent } from 'react';
import { Ban, Check, ChevronDown } from 'lucide-react';
import { PopoverLayer } from '@/components/ui/popover-layer';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { useWebsiteText } from '@/lib/i18n/use-website-text';
import { colorHex, hsvToHex, hexToHsv, type HSV } from '@/lib/message-color';
import styles from './color-picker.module.css';

/** One picker for profile design, embeds and native Components V2 messages. */
export function DesignColorPicker({value,onChange,disabled=false,allowNone=true,label}: {
  value: string | null; onChange:(value:string|null)=>void; disabled?:boolean; allowNone?:boolean; label?:string;
}) {
  const {language} = useLanguage();
  const t=(de:string,en:string)=>language==='de'?de:en;
  const tr=useWebsiteText();
  const title=label ? tr(label) : t('Farbe','Colour');
  const noColor=t('Keine Farbe','No color');
  const [open,setOpen]=useState(false);
  const [hex,setHex]=useState((value || '#BE1FB6').slice(1).toUpperCase());
  const [hsv,setHsv]=useState(()=>hexToHsv(value || '#BE1FB6'));
  const latest=useRef(hsv);
  const emitted=useRef<string|null|undefined>(undefined);
  const anchor=useRef<HTMLButtonElement>(null);
  const id=useId();
  const close=useCallback(()=>setOpen(false),[]);
  const focusPopup=useCallback((node:HTMLDivElement|null)=>node?.focus({preventScroll:true}),[]);
  useEffect(()=>{
    setHex((value || hsvToHex(latest.current)).slice(1).toUpperCase());
    if(value && value!==emitted.current){const next=hexToHsv(value);latest.current=next;setHsv(next);}
    emitted.current=undefined;
  },[value]);
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  useEffect(()=>{
    if(!open || !anchor.current)return;
    const check=()=>{if(anchor.current?.matches(':disabled'))setOpen(false);};
    const observer=new MutationObserver(check);
    for(let parent=anchor.current.parentElement;parent;parent=parent.parentElement){
      if(parent.tagName==='FIELDSET')observer.observe(parent,{attributes:true,attributeFilter:['disabled']});
    }
    check();return ()=>observer.disconnect();
  },[open]);
  const change=(next:HSV)=>{
    latest.current=next;setHsv(next);
    const color=hsvToHex(next);emitted.current=color;setHex(color.slice(1));onChange(color);
  };
  const point=(e:PointerEvent<HTMLDivElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    change({...latest.current,s:Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),v:1-Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))});
  };
  const keys=(e:KeyboardEvent<HTMLDivElement>)=>{
    const next={...latest.current},step=e.shiftKey ? 0.1 : 0.01;
    if(e.key==='ArrowLeft')next.s=Math.max(0,next.s-step);
    else if(e.key==='ArrowRight')next.s=Math.min(1,next.s+step);
    else if(e.key==='ArrowUp')next.v=Math.min(1,next.v+step);
    else if(e.key==='ArrowDown')next.v=Math.max(0,next.v-step);
    else return;
    e.preventDefault();change(next);
  };
  return <div className={styles.wrapper} data-color-picker data-no-translate onClick={e=>e.stopPropagation()}>
    <button type="button" ref={anchor} className={styles.trigger} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} aria-label={`${title}: ${value || noColor}`}
      style={{'--picked-color':value || '#666671'} as CSSProperties} onClick={()=>setOpen(v=>!v)}>
      <span className={styles.swatch} style={{background:value || 'transparent'}}>{!value && <Ban size={20}/>}</span><span>{value?.toUpperCase() || noColor}</span><ChevronDown size={17}/>
    </button>
    <PopoverLayer anchor={anchor} open={open} onClose={close} width={320} maxHeight={480} minHeight={0} className={styles.layer}>
      <div id={id} ref={focusPopup} tabIndex={-1} role="dialog" aria-label={title} data-color-dialog data-no-translate className={styles.popup} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){close();anchor.current?.focus();}}}>
        {allowNone && <button type="button" className={styles.none} aria-pressed={value===null} onClick={()=>{onChange(null);close();anchor.current?.focus();}}><Ban size={22}/>{noColor}{value===null && <Check size={17}/>}</button>}
        <div className={styles.saturation} role="slider" tabIndex={0} aria-label={t('Farbfläche','Colour area')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.s*100)} aria-valuetext={`${Math.round(hsv.s*100)}% / ${Math.round(hsv.v*100)}%`}
          style={{backgroundColor:`hsl(${hsv.h},100%,50%)`}} onKeyDown={keys} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);point(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))point(e);}}>
          <span className={styles.cursor} style={{left:`${hsv.s*100}%`,top:`${(1-hsv.v)*100}%`}}/>
        </div>
        <input type="range" className={styles.hue} aria-label={t('Farbton','Hue')} min={0} max={359} step={1} value={Math.round(hsv.h)} onChange={e=>change({...latest.current,h:Number(e.target.value)})}/>
        <label className={styles.hexLabel}>{t('HEX-Code','HEX code')}<span className={styles.hexField}><span aria-hidden="true">#</span><input value={hex} aria-label={t('HEX-Code','HEX code')} maxLength={7} spellCheck={false} autoComplete="off" aria-invalid={!/^[0-9a-f]{6}$/i.test(hex)} onChange={e=>{
          const next=e.target.value.replace(/^#/,'').toUpperCase();setHex(next);
          if(/^[0-9a-f]{6}$/i.test(next)){const color='#'+next;const current=hexToHsv(color);latest.current=current;setHsv(current);emitted.current=color;onChange(color);}
        }} onBlur={()=>{if(!/^[0-9a-f]{6}$/i.test(hex))setHex((value || hsvToHex(latest.current)).slice(1));}}/></span></label>
        {!/^[0-9a-f]{6}$/i.test(hex) && <p className={styles.error} role="status">{t('Bitte sechs Hex-Zeichen eingeben.','Enter six hexadecimal characters.')}</p>}
      </div>
    </PopoverLayer>
  </div>;
}

type Common={value:unknown;disabled?:boolean;label?:string;allowNone?:boolean};
type MessageProps=Common & ({format:'number';onChange:(value:number)=>void}|{format?:'hex'|'bare';onChange:(value:string)=>void});
/** Legacy stores use an explicit marker so black (0) and defaults stay distinct. */
export function MessageColorPicker(props:MessageProps){
  return <DesignColorPicker {...props} value={colorHex(props.value)} onChange={color=>{
    if(props.format==='number')props.onChange(color===null?-1:parseInt(color.slice(1),16));
    else props.onChange(color===null?'none':props.format==='bare'?color.slice(1):color);
  }}/>;
}
