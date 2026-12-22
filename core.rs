// Compact Script 3.0. Single-threaded, synchronous Wasm module, no host imports.
use std::cell::RefCell;
use std::fmt::Write;
thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<String> = const { RefCell::new(String::new()) };
}

#[no_mangle]
pub extern "C" fn reserve(n: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|b| {b.resize(n,0); b.as_mut_ptr()})
}
#[no_mangle]
pub extern "C" fn length() -> usize {OUTPUT.with_borrow(|s| s.len())}
#[no_mangle]
pub extern "C" fn execute(op:u32) -> *const u8 {
    INPUT.with_borrow(|input| OUTPUT.with_borrow_mut(|out|{
        out.clear();
        let result=std::str::from_utf8(input).ok().and_then(|s|run(op,s,out));
        if result.is_none(){out.clear();out.push_str("!error");}
        out.as_ptr()
    }))
}
fn num(x:&str)->Option<f64>{
    let v=x.parse::<f64>().ok()?;
    (v.is_finite() && v.abs()<1e9).then_some(v)
}
fn vector<const N:usize>(s:&str)->Option<[f64;N]> {
    let mut v=[0.;N]; let mut it=s.split(',');
    for item in &mut v {*item=num(it.next()?)?;}
    it.next().is_none().then_some(v)
}
fn round(x:f64)->f64 {((x*1000.+0.5).floor())/1000.}
fn run(op:u32,s:&str,out:&mut String)->Option<()> {
    match op {
        0 => pack(&vector::<6>(s)?,3,out),
        1 => pack(&vector::<4>(s)?,0,out),
        2|3 => {
            let n=if op==2 {6} else {4};
            if !s.bytes().all(|b|b.is_ascii_digit()) {return None;}
            let (e,body)=if op==2 {(s.get(..1)?.parse::<i32>().ok()?,s.get(1..)?)}else{(0,s)};
            let width=body.len()/n;
            if e>3 || width==0 || width>if n==6{5}else{3} || width*n!=body.len(){return None;}
            for i in 0..n {
                if i>0 {out.push(',');}
                let val=body[i*width..(i+1)*width].parse::<u32>().ok()?;
                write!(out,"{}",val as f64/10f64.powi(e)).ok()?;
            }
            Some(())
        },
        4 => copies(s,out),
        5 => {
            // Test for a one-axis translation, returning its axis and signed step.
            let (a,b)=s.split_once(' ')?;
            let (a,b)=(vector::<6>(a)?,vector::<6>(b)?);
            let d:[f64;6]=std::array::from_fn(|i|round(b[i]-a[i]));
            if let Some(k)=(0..3).find(|&k| d[k]!=0. && d[k]==d[k+3] && d.iter().filter(|v|**v!=0.).count()==2){
                write!(out,"{},{}",k,d[k]).ok()?;
            }
            Some(())
        },
        6 => {
            let (a,b)=s.split_once(' ')?;
            let (a,b)=(vector::<6>(a)?,vector::<6>(b)?);
            for k in 0..3 {
                if (a[k]!=b[k] || a[k+3]!=b[k+3]) && (0..6).all(|j| j%3==k || a[j]==b[j])
                    && round(a[k]+b[k+3])==round(a[k+3]+b[k]) {
                    write!(out,"m{}={}",["x","y","z"][k],(a[k]+b[k+3])/2.).ok()?;
                    break;
                }
            }
            Some(())
        },
        _=>None
    }
}
fn pack(values:&[f64],max_exp:i32,out:&mut String)->Option<()>{
    let exp=(0..=max_exp).find(|&e|values.iter().all(|&x|{
        let n=x*10f64.powi(e);
        n>=0. && n<if max_exp==0{1000.}else{100000.} && (n.round()-n).abs()<1e-7
    }))?;
    let ints=values.iter().map(|x|(x*10f64.powi(exp)).round() as u32).collect::<Vec<_>>();
    let width=ints.iter().max()?.to_string().len();
    out.push('~');
    if max_exp!=0 {write!(out,"{}",exp).ok()?;}
    for x in ints {write!(out,"{:0width$}",x).ok()?;}
    Some(())
}
fn copies(s:&str,out:&mut String)->Option<()> {
    let mut it=s.split_whitespace();
    let base=vector::<6>(it.next()?)?;
    let mut mods=Vec::new();
    let mut total=1;
    for m in it {
        let v=vector::<4>(m)?;
        let (axis,n,step,kind)=(v[0] as usize,v[1] as usize,v[2],v[3] as u32);
        if axis>2 || !(1..=512).contains(&n) || mods.len()>=8 || kind>2 || total*n>4096 {return None;}
        total*=n;
        mods.push((axis,n,step,kind));
    }
    for index in 0..total {
        let mut p=base; let mut q=index;let mut rotation=None;
        for &(axis,n,step,kind) in &mods {
            let j=q%n; q/=n;
            if kind==2 {
                // Ring: XZ plane centred on the original cuboid, vertical Y axis.
                let angle=360.*j as f64/n as f64;
                let (sin,cos)=angle.to_radians().sin_cos();
                for i in [0,3] {p[i]+=step*cos;p[i+2]-=step*sin;}
                rotation=Some(angle);
            } else if kind==1 && j>0 {
                (p[axis],p[axis+3])=(2.*step-p[axis+3],2.*step-p[axis]);
            } else if kind==0 {
                p[axis]+=j as f64*step;p[axis+3]+=j as f64*step;
            }
        }
        if index>0 {out.push('\n');}
        for (i,x) in p.iter().enumerate() {
            if x.abs()>=1e9 {return None;}
            if i>0 {out.push(if i==3 {' '}else{','});}
            write!(out,"{}",round(*x)).ok()?;
        }
        if let Some(angle)=rotation {write!(out," r=y{}",round(angle)).ok()?;}
    }
    Some(())
}
