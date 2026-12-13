const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d', {willReadFrequently:true});
const stage = $('dropZone');
const origCanvas = $('originalCanvas'), octx = origCanvas.getContext('2d');
let original = null, fileName = 'image', zoom = 1, toastTimer;

function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
const status = msg => $('statusText').textContent = msg;

// Open an image (click, keyboard, or drop)
function openFile(f){
  if(!f) return;
  if(!f.type.startsWith('image/')) return toast('Please choose an image file.');
  if(f.size > 25 * 1024 * 1024) return toast('That image is larger than 25 MB.');
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 2400 / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * s);
    canvas.height = Math.round(img.height * s);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    original = ctx.getImageData(0, 0, canvas.width, canvas.height);
    origCanvas.width = canvas.width; origCanvas.height = canvas.height;
    octx.putImageData(original, 0, 0);
    fileName = f.name.replace(/\.[^.]+$/, '');
    stage.classList.add('has-image');
    $('imageMeta').textContent = f.name + ' · ' + canvas.width + ' × ' + canvas.height;
    status('Editing ' + f.name);
    zoom = 1; fit();
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => toast('That image could not be opened.');
  img.src = URL.createObjectURL(f);
}
$('fileInput').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };

// Zoom: 100% means the image fits the stage
function fit(){
  if(!original) return;
  const cols = stage.clientWidth < 640 ? 1 : 2;
  $('compare').style.gridTemplateColumns = cols === 1 ? 'max-content' : 'repeat(2,max-content)';
  const availW = (stage.clientWidth - 40 - (cols - 1) * 18) / cols;
  const availH = cols === 2 ? stage.clientHeight - 90 : Infinity;
  const base = Math.min(1, availW / canvas.width, availH / canvas.height);
  const w = Math.round(canvas.width * base * zoom) + 'px';
  [canvas, origCanvas].forEach(c => { c.style.width = w; c.style.height = 'auto'; });
  $('zoomValue').textContent = Math.round(zoom * 100) + '%';
}
const setZoom = z => { if(!original) return; zoom = Math.min(3, Math.max(.25, z)); fit(); };
$('zoomIn').onclick = () => setZoom(zoom + .25);
$('zoomOut').onclick = () => setZoom(zoom - .25);
addEventListener('resize', fit);

// Pixel operations (each works on the matrix of pixel values)
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
const ops = {
  gray(d){ for(let i=0;i<d.length;i+=4){ const g = .299*d[i] + .587*d[i+1] + .114*d[i+2]; d[i]=d[i+1]=d[i+2]=g; } },
  bw(d){ for(let i=0;i<d.length;i+=4){ const v = (.299*d[i] + .587*d[i+1] + .114*d[i+2]) > 128 ? 255 : 0; d[i]=d[i+1]=d[i+2]=v; } },
  brighter(d){ for(let i=0;i<d.length;i+=4){ d[i]=clamp(d[i]+25); d[i+1]=clamp(d[i+1]+25); d[i+2]=clamp(d[i+2]+25); } },
  darker(d){ for(let i=0;i<d.length;i+=4){ d[i]=clamp(d[i]-25); d[i+1]=clamp(d[i+1]-25); d[i+2]=clamp(d[i+2]-25); } },
  invert(d){ for(let i=0;i<d.length;i+=4){ d[i]=255-d[i]; d[i+1]=255-d[i+1]; d[i+2]=255-d[i+2]; } },
  mirror(d, w, h){
    for(let y=0;y<h;y++) for(let x=0;x<w>>1;x++){
      const a=(y*w+x)*4, c=(y*w+(w-1-x))*4;
      for(let k=0;k<4;k++){ const t=d[a+k]; d[a+k]=d[c+k]; d[c+k]=t; }
    }
  }
};
const labels = {gray:'Monochrome applied', bw:'Converted to black & white', brighter:'Brightened', darker:'Deepened', invert:'Inverted', mirror:'Mirrored'};

document.querySelectorAll('[data-action]').forEach(btn => btn.addEventListener('click', () => {
  if(!original) return toast('Open an image first.');
  const a = btn.dataset.action;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  ops[a](img.data, canvas.width, canvas.height);
  ctx.putImageData(img, 0, 0);
  status(labels[a]);
}));

$('resetButton').onclick = () => {
  if(!original) return toast('Open an image first.');
  ctx.putImageData(original, 0, 0);
  status('Back to the original'); toast('All edits cleared.');
};

// Save as JPG
function save(){
  if(!original) return toast('Open an image first.');
  canvas.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = fileName + '-edited.jpg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Saved to your downloads.');
  }, 'image/jpeg', .92);
}
$('saveButton').onclick = save;

// Drag and drop, keyboard shortcuts
['dragenter','dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); $('dropOverlay').classList.add('active'); }));
['dragleave','drop'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); $('dropOverlay').classList.remove('active'); }));
stage.addEventListener('drop', e => openFile(e.dataTransfer.files[0]));
addEventListener('keydown', e => {
  if(document.body.classList.contains('intro-open')) return;
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's'){ e.preventDefault(); save(); }
  else if(e.key.toLowerCase() === 'o' && !e.ctrlKey && !e.metaKey) $('fileInput').click();
});

// Intro: click to open the curtains and reveal the editor
$('enterBtn').addEventListener('click', () => {
  const intro = $('intro');
  intro.classList.add('opening');
  document.body.classList.add('ready');
  setTimeout(() => {
    intro.classList.add('gone');
    document.body.classList.remove('intro-open');
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1400);
});
$('enterBtn').focus();
