export function Radar({ preview }: { preview: boolean }) {
  return <div className="training-control" aria-label="Training format">
    <div className="control-head"><span>TRAINING CONTROL</span><span>HH / 01</span></div>
    <div className="radar" aria-hidden="true">
      <span className="radar-label">TRAINING</span><div className="sweep"/><div className="radar-diamond"/><i className="radar-core"/>
    </div>
    <dl><div><dt>STATUS</dt><dd><i className="red-dot"/> {preview ? 'PREVIEW' : 'ENQUIRIES'}</dd></div><div><dt>MODE</dt><dd>ONLINE</dd></div><div><dt>TRAINING</dt><dd>LIVE + PRACTICAL</dd></div><div><dt>REGION</dt><dd>MALAYSIA / GLOBAL</dd></div></dl>
  </div>;
}
