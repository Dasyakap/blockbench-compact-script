(function () {
  /* MODULES */
  const FACES = { n: 'north', e: 'east', s: 'south', w: 'west', u: 'up', d: 'down' };
  const FACE_KEYS = Object.keys(FACES);
  const CHANNELS = { rot: 'rotation', pos: 'position', scale: 'scale' };
  const CHANNELS_OUT = { rotation: 'rot', position: 'pos', scale: 'scale' };
  const LOOPS = ['once', 'hold', 'loop'];
  const V3 = /^-?[\d.]+(,-?[\d.]+){2}$/;
  const V4 = /^-?[\d.]+(,-?[\d.]+){3}$/;
  const actions = [];

  const r3 = v => Math.round(v * 1000) / 1000;
  const san = s => String(s).trim().replace(/\s+/g, '_');
  const vec = a => a.map(r3).join(',');
  const nums = s => s.split(',').map(Number);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const texName = t => san(t.name.replace(/\.[^.]+$/, ''));
  const defaultTexture = () => Texture.all.find(x => x.selected) || Texture.all[0];
  const nv = v => {
    const n = Number(v);
    return v !== '' && v != null && isFinite(n) ? r3(n) : String(v == null ? 0 : v).replace(/\s+/g, '') || 0;
  };
  const val = s => (s !== '' && isFinite(Number(s)) ? Number(s) : s);
  const hasSel = n => (n instanceof Group ? n.selected || n.children.some(hasSel) : !!n.selected);
  const count = ns => ns.reduce((s, n) => s + (n.g ? count(n.children) : 1), 0);
  const uniq = (seen, name) => {
    const b = san(name);
    const n = (seen.get(b) || 0) + 1;
    seen.set(b, n);
    return n === 1 ? b : b + '_' + n;
  };

  function rotOut(a) {
    const idx = [0, 1, 2].filter(i => a[i]);
    if (idx.length === 1) return 'xyz'[idx[0]] + r3(a[idx[0]]);
    return vec(a);
  }

  function rotIn(s) {
    const m = /^([xyz])(-?[\d.]+)$/.exec(s);
    if (m) {
      const a = [0, 0, 0];
      a['xyz'.indexOf(m[1])] = Number(m[2]);
      return a;
    }
    return V3.test(s) ? nums(s) : null;
  }

  function matchesAuto(c) {
    const keys = Object.values(FACES);
    const saved = keys.map(k => ({ uv: c.faces[k].uv.slice(), rotation: c.faces[k].rotation, off: c.faces[k].texture === null }));
    const prev = c.autouv;
    let same = false;
    try {
      c.autouv = 1;
      c.mapAutoUV();
      same = keys.every((k, i) => {
        if (saved[i].off) return true;
        if (saved[i].rotation) return false;
        return c.faces[k].uv.every((v, j) => Math.abs(v - saved[i].uv[j]) < 0.01);
      });
    } finally {
      keys.forEach((k, i) => {
        c.faces[k].uv = saved[i].uv;
        c.faces[k].rotation = saved[i].rotation;
      });
      c.autouv = prev;
    }
    return same;
  }

  function liveCube(c) {
    const faces = {};
    let tex = null;
    for (const k of FACE_KEYS) {
      const f = c.faces[FACES[k]];
      if (f.texture === null) {
        faces[k] = null;
        continue;
      }
      faces[k] = { uv: f.uv, rotation: f.rotation };
      tex = tex || Texture.all.find(t => t.uuid === f.texture);
    }
    return {
      name: c.name,
      from: c.from,
      to: c.to,
      origin: c.origin,
      rotation: c.rotation,
      inflate: c.inflate,
      shade: c.shade,
      tex: tex ? texName(tex) : null,
      faces,
      auto: () => matchesAuto(c)
    };
  }

  function liveTree(nodes, all) {
    const res = [];
    for (const n of nodes) {
      if (n instanceof Group) {
        if (!all && !hasSel(n)) continue;
        res.push({ g: true, name: n.name, origin: n.origin, rotation: n.rotation, children: liveTree(n.children, all || n.selected) });
      } else if (n instanceof Cube && (all || n.selected)) {
        res.push(liveCube(n));
      }
    }
    return res;
  }

  function liveAnims() {
    return Animator.animations.map(a => ({
      name: a.name,
      length: a.length,
      loop: a.loop,
      tracks: Object.values(a.animators)
        .filter(an => an instanceof BoneAnimator)
        .flatMap(an =>
          Object.keys(CHANNELS_OUT)
            .map(ch => ({
              bone: an.name,
              ch: CHANNELS_OUT[ch],
              kfs: (an[ch] || []).map(k => {
                const d = k.data_points[0] || {};
                return { time: k.time, v: [d.x, d.y, d.z] };
              })
            }))
            .filter(t => t.kfs.length)
        )
    }));
  }

  function emitTree(nodes, depth, mode, single, out, seen = { g: new Map(), c: new Map() }) {
    const pad = '  '.repeat(depth);
    for (const n of nodes) {
      if (n.g) {
        const p = [pad + 'g', uniq(seen.g, n.name), vec(n.origin)];
        if (n.rotation.some(Boolean)) p.push('r=' + rotOut(n.rotation));
        out.push(p.join(' '));
        emitTree(n.children, depth + 1, mode, single, out, seen);
      } else {
        const p = [pad + 'c', uniq(seen.c, n.name), vec(n.from), vec(n.to)];
        if (n.rotation.some(Boolean)) p.push('o=' + vec(n.origin), 'r=' + rotOut(n.rotation));
        if (n.inflate) p.push('inf=' + r3(n.inflate));
        if (n.shade === false) p.push('sh=0');
        if (n.tex && !single) p.push('t=' + n.tex);
        const skip = mode === 'none' || (mode === 'auto' && n.auto && n.auto());
        for (const k of FACE_KEYS) {
          const f = n.faces[k];
          if (f === null) p.push(k + '=-');
          else if (!skip && f.uv) p.push(k + '=' + vec(f.uv) + (f.rotation ? '@' + f.rotation : ''));
        }
        out.push(p.join(' '));
      }
    }
  }

  function emitAnims(list, out) {
    for (const a of list) {
      out.push(['a', san(a.name), r3(a.length), a.loop].join(' '));
      for (const t of a.tracks) {
        const kfs = t.kfs.slice().sort((x, y) => x.time - y.time);
        out.push('  ' + [san(t.bone), t.ch, ...kfs.map(k => r3(k.time) + ':' + k.v.map(nv).join(','))].join(' '));
      }
    }
  }

  function outlineOut(tree, depth, out) {
    const pad = '  '.repeat(depth);
    let loose = 0;
    for (const n of tree) {
      if (n.g) {
        out.push(pad + san(n.name) + ' ' + count(n.children));
        outlineOut(n.children, depth + 1, out);
      } else loose++;
    }
    if (loose) out.push(pad + '(cubes) ' + loose);
  }

  function buildScript(f) {
    const out = [];
    if (f.scope === 'outline') {
      const tree = liveTree(Outliner.root, true);
      out.push('cubes ' + count(tree));
      outlineOut(tree, 0, out);
      return out.join('\n');
    }
    const all = f.scope === 'all';
    emitTree(liveTree(Outliner.root, all), 0, f.uv, Texture.all.length <= 1, out);
    if (all && f.anim) emitAnims(liveAnims(), out);
    return out.join('\n');
  }

  function fromJava(m) {
    const els = m.elements || [];
    const texOf = ref => {
      if (!ref) return null;
      const p = ref.startsWith('#') ? (m.textures || {})[ref.slice(1)] : ref;
      return p ? san(String(p).split(/[\/:]/).pop()) : null;
    };
    const cube = (e, i) => {
      const faces = {};
      const fo = e.faces || {};
      let tex = null;
      for (const k of FACE_KEYS) {
        const f = fo[FACES[k]];
        if (!f) {
          faces[k] = null;
          continue;
        }
        faces[k] = { uv: f.uv || null, rotation: f.rotation || 0 };
        tex = tex || texOf(f.texture);
      }
      const r = e.rotation;
      const rot = [0, 0, 0];
      if (r && r.axis) rot['xyz'.indexOf(r.axis)] = r.angle || 0;
      return {
        name: e.name || 'cube' + i,
        from: e.from,
        to: e.to,
        origin: (r && r.origin) || [8, 8, 8],
        rotation: rot,
        inflate: 0,
        shade: e.shade !== false,
        tex,
        faces
      };
    };
    const used = new Set();
    const build = list =>
      list.map(x => {
        if (typeof x === 'number') {
          used.add(x);
          return cube(els[x], x);
        }
        return { g: true, name: x.name || 'group', origin: x.origin || [0, 0, 0], rotation: [0, 0, 0], children: build(x.children || []) };
      });
    const tree = build(m.groups || []);
    els.forEach((e, i) => {
      if (!used.has(i)) tree.push(cube(e, i));
    });
    const single = new Set(Object.entries(m.textures || {}).filter(([k]) => k !== 'particle').map(([, v]) => v)).size <= 1;
    return { tree, single, anims: [] };
  }

  function fromBB(m) {
    const groups = new Map((m.groups || []).map(g=>[g.uuid,g]));
    const texs = (m.textures || []).map(t => san(String(t.name || '').replace(/\.[^.]+$/, '')));
    const els = new Map((m.elements || []).filter(e => !e.type || e.type === 'cube').map(e => [e.uuid, e]));
    const cube = e => {
      const faces = {};
      let tex = null;
      for (const k of FACE_KEYS) {
        const f = e.faces && e.faces[FACES[k]];
        if (!f || f.texture === null) {
          faces[k] = null;
          continue;
        }
        faces[k] = { uv: f.uv || null, rotation: f.rotation || 0 };
        if (typeof f.texture === 'number') tex = tex || texs[f.texture];
      }
      return {
        name: e.name || 'cube',
        from: e.from,
        to: e.to,
        origin: e.origin || [0, 0, 0],
        rotation: e.rotation || [0, 0, 0],
        inflate: e.inflate || 0,
        shade: e.shade !== false,
        tex,
        faces
      };
    };
    const walk = list =>
      list
        .map(x => {
          if (typeof x === 'string') return els.has(x) ? cube(els.get(x)) : null;
          const meta=groups.get(x.uuid) || x;
          return { g: true, name: meta.name || 'group', origin: meta.origin || [0, 0, 0], rotation: meta.rotation || [0, 0, 0], children: walk(x.children || []) };
        })
        .filter(Boolean);
    const anims = (m.animations || []).map(a => {
      const tracks = [];
      for (const id in a.animators || {}) {
        const an = a.animators[id];
        if (an.type && an.type !== 'bone') continue;
        const by = {};
        (an.keyframes || []).forEach(k => {
          const ch = CHANNELS_OUT[k.channel];
          if (!ch) return;
          const d = (k.data_points || [])[0] || {};
          (by[ch] = by[ch] || []).push({ time: k.time, v: [d.x, d.y, d.z] });
        });
        for (const ch in by) tracks.push({ bone: groups.get(id)?.name || an.name, ch, kfs: by[ch] });
      }
      return { name: a.name || 'anim', length: a.length || 0, loop: a.loop || 'once', tracks };
    });
    return { tree: walk(m.outliner || []), single: texs.length <= 1, anims };
  }

  // Only collapse a row/grid if its full expansion matches every original line.
  function foldGrid(lines, start) {
    const match = /^(\s*)c (\S+) (\S+) (\S+)(.*)$/.exec(lines[start]);
    if (!match || !V3.test(match[3]) || !V3.test(match[4]) || / (?:o|rn)=/.test(match[5])) return;
    const [,pad,name,from,to,tail] = match, base = nums(from+','+to);
    const at = i => {
      const line = lines[start+i] || '', prefix = pad+'c '+name+'_'+(i+1)+' ';
      if (!line.startsWith(prefix) || !line.endsWith(tail)) return;
      const pair = line.slice(prefix.length,line.length-tail.length).split(' ');
      if (pair.length===2 && pair.every(x=>V3.test(x))) return nums(pair.join(','));
    };
    const shift = i => {
      const v = at(i);
      if (!v) return;
      const result=rust(5,base.join(',')+' '+v.join(','));
      if(result){const [axis,step]=nums(result);return {axis,step};}
    };
    const x = shift(1);
    if (!x) return;
    if (!/ r=/.test(tail) && !at(2) && !/ (?:ring=|\*)/.test(tail)) {
      const mirror=rust(6,base.join(',')+' '+at(1).join(','));
      const line=pad+':'+name+' '+base.join(' ')+' '+mirror+tail;
      if(mirror && expand(line)===lines.slice(start,start+2).join('\n'))return {line,n:2};
    }
    const fits = (i,j,y) => {
      const v = at(j*width+i);
      return v && v.every((n,k)=>n===r3(base[k]+(k%3===x.axis ? i*x.step : 0)+(y && k%3===y.axis ? j*y.step : 0)));
    };
    let width=2,height=1;
    while (width<512 && fits(width,0)) width++;
    const y=shift(width);
    if (y && y.axis!==x.axis) {
      outer: while (height<512 && (height+1)*width<=4096) {
        for(let i=0;i<width;i++) if(!fits(i,height,y)) break outer;
        height++;
      }
    }
    if (width*height<3) return;
    const mod=(n,d)=>' *'+n+'xyz'[d.axis]+d.step;
    const line=pad+':'+name+' '+base.join(' ')+mod(width,x)+(height>1?mod(height,y):'')+tail;
    const n=width*height;
    if (line.length*n>2000000 || expand(line)!==lines.slice(start,start+n).join('\n')) return;
    return {line,n};
  }

  function shortUV(value) {
    if (!/^\d{1,3}(,\d{1,3}){3}$/.test(value)) return value;
    return rust(1,value);
  }

  function longUV(value) {
    if (!/^~(?:\d{4}|\d{8}|\d{12})$/.test(value)) return value;
    return rust(3,value.slice(1));
  }

  function ultra(text) {
    const lines=text.split('\n'), result=[];
    let inAnim=false;
    for(let i=0;i<lines.length;i++) {
      const line=lines[i];
      if (/^\S/.test(line)) inAnim=line.startsWith('a ');
      if(inAnim) {
        const t=line.trim().split(/\s+/);
        if (t.length>2 && ['rot','pos'].includes(t[1])) {
          const frames=t.slice(2).map(x=>x.split(':'));
          for(let k=0;k<3;k++) if(frames.every(f=>f.length===2 && V3.test(f[1]) &&
            f[1].split(',').every((v,j)=>j===k || v==='0'))) {
            t[1]+='xyz'[k];
            for(let j=0;j<frames.length;j++) t[j+2]=frames[j][0]+':'+frames[j][1].split(',')[k];
            break;
          }
        }
        result.push(line.startsWith(' ')?'  '+t.join(' '):line);
        continue;
      }
      const grid=foldGrid(lines,i);
      if (grid) {result.push(grid.line); i+=grid.n-1;}
      else result.push(line);
    }
    // Grid rows use model units. Keep the global scale at 1 in mixed scripts.
    const hasGrid=result.some(x=>x.trim().startsWith(':'));
    return pack(result.join('\n'),hasGrid?'grid':'packed');
  }

  // Version 2 is a text front end. Keep the v1 command interpreter unchanged.
  function pack(text, format) {
    if (!format || format === 'classic' || !text) return text;
    if (format === 'auto') return choose(text).text;
    if (format === 'v3') return compact3(text);
    if (format === 'ultra') return ultra(text);
    const packed = format === 'packed' || format === 'grid';
    const lines = text.split('\n');
    const palette = [], hits = new Map();
    const rows = lines.map(line => {
      const [op, name, a, b, ...args] = line.trim().split(/\s+/);
      if (op !== 'c' || !V3.test(a) || !V3.test(b)) return {line};
      const faces = args.filter(v => /^[neswud]=/.test(v));
      let uv;
      if (faces.length === 6) {
        const freq = new Map();
        for (const f of faces) freq.set(f.slice(2), (freq.get(f.slice(2)) || 0) + 1);
        for (const [value, n] of freq) if (n >= 4) uv = value;
        if (uv && uv !== '-') hits.set(uv, (hits.get(uv) || 0) + 1);
      }
      return {pad:line.match(/^ */)[0], name, xyz:nums(a + ',' + b), uv,
        args:args.filter(v => !uv || !/^[neswud]=/.test(v) || v.slice(2) !== uv)};
    });
    for (const [uv,n] of hits) if (n >= 2) palette.push(uv);
    const coords = rows.flatMap(r => r.xyz || []);
    const scale = packed ? 1 : format === 'dense' && coords.some(x=>r3(x*10)%1 !== 0) && coords.filter(x=>r3(x*100)%1===0 && x>=0 && x<100).length > coords.length*0.85 ? 100 : [10,100].find(s => coords.filter(x => !Number.isInteger(x) &&
      r3(x*s) % 1 === 0 && Math.abs(x*s)<1000).length > 3 &&
      coords.filter(x => Math.abs(x*s)>=1000).length < coords.length/4) || 1;
    const out = scale !== 1 || palette.length ? [['!'+scale,...palette.map(v=>packed?shortUV(v):v)].join(' ')] : [];
    for (const row of rows) {
      if (row.line !== undefined) { out.push(row.line); continue; }
      const values = row.xyz.map(x => r3(x*scale));
      const p = [row.pad + ':' + row.name];
      if (packed && values.every(x=>x>=0 && x<100)) {
        p.push(rust(0,values.join(',')));
      } else if (format === 'dense' && values.every(x => Number.isInteger(x) && x>=0 && x<10000)) {
        const width = Math.max(...values)<1000 ? 3 : 4;
        p.push('=' + values.map(x=>String(x).padStart(width,'0')).join(''));
      } else p.push(...values);
      if (row.uv) {
        const id = palette.indexOf(row.uv);
        p.push(id < 0 ? 'uv='+(packed?shortUV(row.uv):row.uv) : '@'+id);
      }
      out.push(p.concat(packed?row.args.map(s=>/^[neswud]=/.test(s)?s.slice(0,2)+shortUV(s.slice(2)):s):row.args).join(' '));
    }
    return out.join('\n');
  }

  const numberToken = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
  const validUV = s => s === '-' || (/^(?:[^@]+)(?:@(?:0|90|180|270))?$/.test(s) &&
    s.split('@')[0].split(',').length === 4 &&
    s.split('@')[0].split(',').every(v => numberToken.test(v) && Number.isFinite(+v)));

  function expand(text) {
    let scale = 1, palette = [], serial = 0, total = 0, inTrack = false;
    const lines = text.replace(/\t/g,'  ').split(/\r?\n/).map(unpack3), out = [];
    const used = new Set(Outliner.elements.map(e => san(e.name)));
    for (const line of lines) {
      const m = /^(?:c\s+|:)(\S+)/.exec(line.trim());
      if (m) used.add(m[1]);
    }
    for (const [i,raw] of lines.entries()) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('```')) continue;
      if (/^\S/.test(raw)) inTrack = /^a\s/.test(raw);
      const narrow=inTrack && /^(\s+)(\S+) (rot|pos)([xyz]) (.+)$/.exec(raw);
      if (narrow) {
        const [,pad,bone,ch,axis,frames]=narrow;
        const full=frames.trim().split(/\s+/).map(k=>{
          const [time,x,...rest]=k.split(':');
          if (rest.length || !numberToken.test(time) || !numberToken.test(x)) throw Error('Invalid keyframe on line '+(i+1));
          const v=[0,0,0]; v['xyz'.indexOf(axis)]=x;
          return time+':'+v.join(',');
        });
        out.push(pad+bone+' '+ch+' '+full.join(' '));
        continue;
      }
      if (!/^[!:]/.test(line)) { out.push(raw); continue; }
      const fail = msg => { throw new Error('Line '+(i+1)+': '+msg); };
      const [head,...t] = line.split(/\s+/);
      if (head.startsWith('!')) {
        if (!/^!(1|10|100|1000)$/.test(head) || !t.map(longUV).every(validUV)) fail('invalid scale or palette');
        scale = +head.slice(1);
        palette = t.map(longUV);
        continue;
      }
      let name = head.slice(1);
      if (!name) {
        do { name = 'box'+(++serial); } while (used.has(name));
        used.add(name);
      }
      let xyz;
      if (/^~[0-3](?:\d{6}){1,5}$/.test(t[0])) {
        xyz=rust(2,t.shift().slice(1)).split(',');
      } else if (/^=(?:\d{18}|\d{24})$/.test(t[0])) {
        const digits=t.shift().slice(1);
        xyz=digits.match(digits.length===18 ? /.../g : /..../g);
      } else xyz=t.splice(0,6);
      if (xyz.length !== 6 || !xyz.every(v => numberToken.test(v) && Number.isFinite(+v))) fail('expected six coordinates');
      const base = xyz.map(x => +x/scale);
      const opts = [], copies = [];
      let uv;
      for (const arg of t) {
        if (arg.startsWith('@')) {
          if (!/^@\d+$/.test(arg) || palette[+arg.slice(1)] === undefined) fail('unknown palette index');
          uv = palette[+arg.slice(1)];
        } else if (arg.startsWith('uv=')) {
          uv = longUV(arg.slice(3));
          if (!validUV(uv)) fail('invalid UV');
        } else if (arg.startsWith('ring=')) {
          const m=/^ring=(\d+),([\d.]+)$/.exec(arg);
          if(!m || +m[1]<2 || +m[1]>512 || !numberToken.test(m[2]) || +m[2]<=0)fail('expected ring=count,radius');
          copies.push({axis:1,n:+m[1],step:+m[2]/scale,ring:true});
        } else if (arg.startsWith('*') || /^m[xyz]=/.test(arg)) {
          const m = /^\*(\d+)([xyz])(.+)$/.exec(arg);
          const axis = 'xyz'.indexOf(m ? m[2] : arg[1]);
          const step = m ? m[3] : arg.slice(3);
          const n = m ? +m[1] : 2;
          if ((!m && arg[0]==='*') || n<1 || n>512 || !numberToken.test(step) || !Number.isFinite(+step)) fail('bad copy modifier');
          copies.push({axis,step:+step/scale,n,mirror:!m});
        } else opts.push(/^[neswud]=~/.test(arg)?arg.slice(0,2)+longUV(arg.slice(2)):arg);
      }
      if(copies.some(c=>c.ring) && (copies.length!==1 || opts.some(x=>x.startsWith('r='))))fail('ring must be used alone');
      const count = copies.reduce((n,c) => n*c.n,1);
      total += count;
      if (total > 4096 || copies.length>8 || count*line.length>2000000) fail('copy limit exceeded');
      if (copies.length && opts.some(s => /^(rn|o)=/.test(s))) fail('copies use center pivots and generated names');
      if (copies.some(c=>c.mirror) && opts.some(s=>s.startsWith('r='))) fail('mirror supports unrotated geometry only');
      const args = uv ? FACE_KEYS.filter(k=>!opts.some(s=>s.startsWith(k+'='))).map(k=>k+'='+uv).concat(opts) : opts;
      const pad = raw.match(/^ */)[0];
      const spec = [base.join(','),...copies.map(c=>[c.axis,c.n,c.step,c.ring?2:c.mirror?1:0].join(','))];
      const generated=rust(4,spec.join(' ')).split('\n');
      generated.forEach((geometry,index)=>{
        const id = index ? name+'_'+(index+1) : name;
        out.push([pad+'c',id,geometry,...args].join(' '));
      });
    }
    return out.join('\n');
  }




  function copyText(text, note) {
    if (!text) return Blockbench.showQuickMessage('Nothing to export', 2000);
    Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(
      () => Blockbench.showQuickMessage('Copied ' + text.split('\n').length + ' lines | '+tokens(text)+' tokens' + (note || ''), 2500),
      () =>
        new Dialog({
          id: 'compact_text',
          title: 'Compact Export',
          form: { out: { label: 'Text', type: 'textarea', value: text, height: 300 } },
          singleButton: true
        }).show()
    );
  }

  function convertFile(file) {
    let m;
    try {
      m = JSON.parse(file.content);
    } catch (e) {
      return Blockbench.showQuickMessage('Invalid model file', 2000);
    }
    try {
    const model = Array.isArray(m.outliner) ? fromBB(m) : fromJava(m);
    const out = [];
    emitTree(model.tree, 0, 'all', model.single, out);
    emitAnims(model.anims, out);
    const kb = n => Math.max(1, Math.round(n / 1024)) + ' KB';
    const text = pack(out.join('\n'), 'auto');
    copyText(text, ' (' + kb(text.length) + ' from ' + kb(file.content.length) + ')');
    } catch(e) {
      Blockbench.showQuickMessage('Cannot convert file: '+e.message,4000);
    }
  }

  function convertDialog() {
    Blockbench.import({ extensions: ['json', 'bbmodel'], type: 'Model', readtype: 'text', multiple: false }, files => {
      if (files && files[0]) convertFile(files[0]);
    });
  }

  function parseArgs(tokens) {
    const pos = [];
    const kv = {};
    const bad = [];
    for (const tok of tokens) {
      const i = tok.indexOf('=');
      if (i > 0) kv[tok.slice(0, i)] = tok.slice(i + 1);
      else if (V3.test(tok)) pos.push(nums(tok));
      else bad.push(tok);
    }
    return { pos, kv, bad };
  }

  function find(name, kind) {
    const pool = kind === 'g' ? Group.all : Outliner.elements.filter(e => e instanceof Cube);
    return pool.find(n => san(n.name) === name);
  }

  function resolveParent(kv, depth, stack, created, warn, name) {
    if (kv.in !== undefined) {
      if (kv.in === '-') return 'root';
      const g = find(kv.in, 'g');
      if (!g) warn.push(name + ': group ' + kv.in + ' not found');
      return g || null;
    }
    return created && depth > 0 ? stack[depth - 1] || null : null;
  }

  function place(node, parent, created) {
    if (!parent) return;
    if (created && parent === 'root') return;
    node.addTo(parent);
  }

  function groupLine(t, depth, stack, warn, stat) {
    const name = t[1];
    if (!name) throw new Error('group name missing');
    const { pos, kv, bad } = parseArgs(t.slice(2));
    bad.forEach(b => warn.push(name + ': ? ' + b));
    const data = {};
    if (pos[0]) data.origin = pos[0];
    if (kv.r !== undefined) {
      const a = rotIn(kv.r);
      if (a) data.rotation = a;
      else warn.push(name + ': r=' + kv.r);
    }
    let g = find(name, 'g');
    const created = !g;
    if (created) {
      g = new Group(Object.assign({ name }, data)).init();
      stat.created++;
    } else {
      g.extend(data);
      stat.updated++;
    }
    place(g, resolveParent(kv, depth, stack, created, warn, name), created);
    if (kv.rn) g.name = kv.rn;
    stack.length = depth;
    stack[depth] = g;
  }

  function cubeLine(t, depth, stack, warn, stat) {
    stack.length = Math.min(stack.length, depth);
    const name = t[1];
    if (!name) throw new Error('cube name missing');
    const { pos, kv, bad } = parseArgs(t.slice(2));
    bad.forEach(b => warn.push(name + ': ? ' + b));
    const data = {};
    if (pos[0]) data.from = pos[0];
    if (pos[1]) data.to = pos[1];
    if (kv.o !== undefined) {
      if (V3.test(kv.o)) data.origin = nums(kv.o);
      else warn.push(name + ': o=' + kv.o);
    }
    if (kv.r !== undefined) {
      const a = rotIn(kv.r);
      if (a) data.rotation = a;
      else warn.push(name + ': r=' + kv.r);
    }
    if (kv.inf !== undefined) data.inflate = Number(kv.inf) || 0;
    if (kv.sh !== undefined) data.shade = kv.sh !== '0';

    let c = find(name, 'c');
    const created = !c;
    if (created) {
      if (!data.from || !data.to) {
        warn.push(name + ': from and to required');
        return;
      }
      if (data.rotation && !data.origin) data.origin = data.from.map((v, i) => (v + data.to[i]) / 2);
      c = new Cube(Object.assign({ name }, data)).init();
      stat.created++;
    } else {
      c.extend(data);
      stat.updated++;
    }
    place(c, resolveParent(kv, depth, stack, created, warn, name), created);
    if (kv.rn) c.name = kv.rn;

    if (kv.t !== undefined) {
      const tex = Texture.all.find(x => texName(x) === kv.t);
      if (tex) c.applyTexture(tex, true);
      else warn.push(name + ': texture ' + kv.t + ' not found');
    } else if (created) {
      const tex = defaultTexture();
      if (tex) c.applyTexture(tex, true);
    }

    let faced = false;
    for (const k of FACE_KEYS) {
      if (kv[k] === undefined) continue;
      const f = c.faces[FACES[k]];
      if (kv[k] === '-') {
        f.texture = null;
        continue;
      }
      faced = true;
      const m = /^([^@]+)(?:@(\d+))?$/.exec(kv[k]);
      if (m && V4.test(m[1])) {
        f.uv = nums(m[1]);
        f.rotation = Number(m[2] || 0);
      } else warn.push(name + ': ' + k + '=' + kv[k]);
    }
    if (faced) c.autouv = 0;
    else if (created) c.autouv = 1;
    if (!faced && c.autouv && (created || data.from || data.to)) c.mapAutoUV();
  }

  function delLine(t, warn, stat) {
    for (const name of t.slice(1)) {
      const n = find(name, 'g') || find(name, 'c');
      if (!n) {
        warn.push('del ' + name + ': not found');
        continue;
      }
      n.remove(false);
      stat.deleted++;
    }
  }

  function animHead(t, warn, stat) {
    if (!Format.animation_mode) {
      warn.push('animations are not supported by this format');
      return null;
    }
    const name = t[1];
    if (!name) throw new Error('animation name missing');
    const len = t[2] !== undefined ? Number(t[2]) : 0;
    const loop = LOOPS.includes(t[3]) ? t[3] : null;
    let a = Animator.animations.find(x => san(x.name) === name);
    if (!a) {
      a = new Animation({ name, length: len || 1, loop: loop || 'once' });
      a.add(false);
      stat.anim++;
    } else {
      if (len) a.length = len;
      if (loop) a.loop = loop;
    }
    return a;
  }

  function animTrack(a, t, warn) {
    const [bone, ch, ...kfs] = t;
    const channel = CHANNELS[ch];
    const g = find(bone, 'g');
    if (!g || !channel) {
      warn.push(bone + ' ' + ch + ': bone or channel not found');
      return;
    }
    const an = a.getBoneAnimator(g);
    const frames = [];
    for (const k of kfs) {
      const i = k.indexOf(':');
      const time = Number(k.slice(0, i));
      const v = k.slice(i + 1).split(',');
      if (i < 1 || v.length !== 3 || v.some(x=>!x) || !Number.isFinite(time) || time<0) {
        warn.push(bone + ' ' + ch + ': ' + k);
        return;
      }
      frames.push({
        time,
        channel,
        data_points: [{ x: val(v[0]), y: val(v[1]), z: val(v[2]) }],
        interpolation: 'linear'
      });
    }
    if (!frames.length) return;
    an[channel].length=0;
    frames.forEach(frame=>an.addKeyframe(frame));
  }

  function applyScript(text) {
    if (typeof Project === 'undefined' || !Project) return Blockbench.showQuickMessage('No project open', 2000);
    const warn = [];
    try { text = expand(text); } catch (e) { return Blockbench.showQuickMessage(e.message, 4500); }
    if (!text.trim()) return;
    const stat = { created: 0, updated: 0, deleted: 0, anim: 0 };
    const stack = [];
    let anim = null;
    let inAnim = false;
    Undo.initEdit({
      elements: Outliner.elements.slice(),
      groups: Group.all.slice(),
      outliner: true,
      animations: Animator.animations.slice()
    });
    for (const raw of text.replace(/\t/g, '  ').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('```')) continue;
      const depth = Math.floor(raw.match(/^ */)[0].length / 2);
      const t = line.split(/\s+/);
      if (depth === 0) inAnim = false;
      try {
        if (t[0] === 'a' && depth === 0) {
          inAnim = true;
          anim = animHead(t, warn, stat);
        } else if (inAnim) {
          if (anim) animTrack(anim, t, warn);
        } else if (t[0] === 'g') groupLine(t, depth, stack, warn, stat);
        else if (t[0] === 'c') cubeLine(t, depth, stack, warn, stat);
        else if (t[0] === 'del') delLine(t, warn, stat);
        else warn.push('? ' + t[0]);
      } catch (e) {
        warn.push(t.slice(0, 2).join(' ') + ': ' + e.message);
      }
    }
    Canvas.updateAll();
    Undo.finishEdit('Apply compact script', {
      elements: Outliner.elements.slice(),
      groups: Group.all.slice(),
      outliner: true,
      animations: Animator.animations.slice()
    });
    updateSelection();
    const sum = Object.entries(stat)
      .filter(([, v]) => v)
      .map(([k, v]) => k + ' ' + v)
      .join(', ');
    Blockbench.showQuickMessage(sum || 'No changes', 2500);
    if (warn.length) {
      new Dialog({
        id: 'compact_warn',
        title: 'Compact Apply',
        lines: warn.slice(0, 30).map(w => '<div>' + esc(w) + '</div>'),
        singleButton: true
      }).show();
    }
  }

  function exportDialog() {
    new Dialog({
      id: 'compact_export',
      title: 'Compact Export',
      form: {
        format: { label: 'Encoding', type: 'select', options: { auto:'Auto (fewest tokens)', v3:'Compact v3', ultra: 'Ultra v2.1', dense: 'Dense v2', tiny: 'Tiny v2', classic: 'Classic v1' }, value: 'auto' },
        scope: {
          label: 'Scope',
          type: 'select',
          options: { all: 'All', selected: 'Selected', outline: 'Outline only' },
          value: 'all'
        },
        uv: {
          label: 'UV',
          type: 'select',
          options: { auto: 'Skip auto UV', all: 'All', none: 'None' },
          value: 'auto'
        },
        anim: { label: 'Animations', type: 'checkbox', value: true }
      },
      buttons: ['Copy', 'Cancel'],
      onConfirm(f) {
        copyText(pack(buildScript(f), f.format));
      }
    }).show();
  }

  function applyDialog() {
    new Dialog({
      id: 'compact_apply',
      title: 'Compact Apply',
      form: { code: { label: 'Script', type: 'textarea', value: '', height: 300 } },
      buttons: ['Apply', 'Cancel'],
      onConfirm(f) {
        applyScript(f.code);
      }
    }).show();
  }

  function applyClipboard() {
    Promise.resolve().then(() => navigator.clipboard.readText()).then(
      txt => applyScript(txt),
      () => Blockbench.showQuickMessage('Clipboard unavailable', 2000)
    );
  }

  const guide = "Compact 3. :name x y z X Y Z corners. Same name edits. *5x2 repeats 5 total step 2 X, mx=8 mirrors, ring=8,6 around Y radius 6. g name 0,0,0 then indent two spaces. a spin 1 loop then indent name roty 0:0 1:360. name~Edigits = six equal fields /10^E. /digits or uv=~digits = four UV fields. !1 palette indexed @0 up. Reply only changed lines with spaced coordinates.";

  Plugin.register('compact_script', {
    title: 'Compact Script',
    author: 'Local',
    description: 'Rust/Wasm geometry, automatic compression, animation tracks and offline token counts.',
    icon: 'code',
    version: '3.0.0',
    min_version: '5.2.0',
    tags: ['Minecraft: Java Edition'],
    variant: 'both',
    onload() {
      const defs = [
        ['compact_tokens','Compact Tokens','calculate',compare],
        ['compact_snapshot','Compact Snapshot','photo_camera',remember],
        ['compact_changes','Compact Export Changes','difference',changes],
        ['compact_prompt', 'Compact Copy AI Guide', 'help', () => copyText(guide)],
        ['compact_export', 'Compact Export', 'upload', exportDialog],
        ['compact_convert', 'Compact Convert File...', 'file_open', convertDialog],
        ['compact_apply_clipboard', 'Compact Apply Clipboard', 'content_paste', applyClipboard],
        ['compact_apply', 'Compact Apply...', 'download', applyDialog]
      ];
      for (const [id, name, icon, click] of defs) {
        const a = new Action(id, { name, description: name, icon, click });
        MenuBar.addAction(a, 'filter');
        actions.push(a);
      }
    },
    onunload() {
      actions.forEach(a => a.delete());
      actions.length = 0;
    }
  });
})();

