import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Paintbrush } from 'lucide-react';
import { HexColorPicker } from 'react-colorful';
import './visualColor.css';

const colors = [
  ['奶油黄', '#f5daa0'],
  ['樱花粉', '#e796af'],
  ['雾霾蓝', '#82acde'],
  ['青瓷绿', '#7bc5aa'],
  ['藤萝紫', '#b49be5'],
  ['杏桃橙', '#f2a474'],
] as const;

export const defaultColor = colors[0][1];
export function readColor(value: unknown) {
  return typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value) ? value.toLowerCase() : defaultColor;
}

export function useVisualColor(color: string) {
  useLayoutEffect(() => {
    if (color === defaultColor) return;
    const root = document.documentElement;
    root.style.setProperty('--visual-color', color);
    root.dataset.tinted = 'true';
    return () => {
      root.style.removeProperty('--visual-color');
      delete root.dataset.tinted;
    };
  }, [color]);
}

export function VisualColor({ color, change }: { color: string; change: (color: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open) panel.current?.scrollIntoView?.({block: 'nearest'});
  }, [open]);
  const preset = colors.find(([, value]) => value === color);
  return <section className="visual-color" aria-label="主视觉颜色">
    <div className="appearance-line">
      <h3><Paintbrush size={18} />主视觉颜色</h3>
      <span>{preset?.[0] ?? color.toUpperCase()}</span>
    </div>
    <div className="color-swatches">
      {colors.map(([name, value]) => <button type="button" key={name} aria-label={name}
        title={name + (value === defaultColor ? '（默认）' : '')} aria-pressed={value === color}
        onClick={() => { setOpen(false); setDraft(null); change(value); }}>
        <i style={{backgroundColor: value}}>{value === color && <Check size={17} />}</i>
      </button>)}
      <button type="button" className="color-more" aria-expanded={open} aria-controls="custom-color"
        onClick={() => { setOpen(!open); setDraft(null); }}>
        <i style={preset ? undefined : {background: color}} />更多<ChevronDown size={14}/>
      </button>
    </div>
    <div ref={panel} id="custom-color" hidden={!open}>
      {open && <>
        <HexColorPicker color={color} onChange={value => {setDraft(null); change(value);}} />
        <div className="color-value">
          <label><i style={{background:color}} />
            <input aria-label="十六进制色值" spellCheck={false} maxLength={7}
              value={draft ?? color.toUpperCase()} onBlur={() => setDraft(null)}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              onChange={e => {
                const text = e.target.value;
                setDraft(text);
                if (/^#?[a-f0-9]{6}$/i.test(text)) change('#' + text.slice(-6).toLowerCase());
              }}/>
          </label>
          <button type="button" onClick={() => {setDraft(null); change(defaultColor);}}>恢复默认</button>
          <button type="button" onClick={() => setOpen(false)}>完成</button>
        </div>
      </>}
    </div>
  </section>;
}
