#!/usr/bin/env python3
"""
apply.py — Greenhouse job application automation using invisible-playwright.

Settings:
  headless = False  (headed, visible browser)
  dry_run  = False  (actually submits the application)

Usage:
  .venv/bin/python apply.py
  .venv/bin/python apply.py --dry-run        # fill but do NOT submit
  .venv/bin/python apply.py --headless       # headless mode
  .venv/bin/python apply.py --job job.json   # custom job file
"""

from __future__ import annotations

import json
import os
import random
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

# ── CLI args ─────────────────────────────────────────────────
argv = sys.argv[1:]
DRY_RUN  = "--dry-run"  in argv or "--no-submit" in argv
HEADLESS = "--headless" in argv
JOB_FILE  = "job.json"
CAND_FILE = "candidate.json"
for i, a in enumerate(argv):
    if a == "--job"       and i + 1 < len(argv): JOB_FILE  = argv[i+1]
    if a == "--candidate" and i + 1 < len(argv): CAND_FILE = argv[i+1]

# ── Reporter ─────────────────────────────────────────────────
class Reporter:
    def __init__(self, root: str = "artifacts"):
        stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
        self.run_dir = Path(root) / f"run-{stamp}"
        self.run_dir.mkdir(parents=True, exist_ok=True)
        self._lines: list[str] = []
        self.screenshots: list[str] = []

    def _log(self, level: str, msg: str) -> None:
        ts = datetime.now().isoformat()
        self._lines.append(f"{ts} [{level}] {msg}")
        print(f"[{level}] {msg}")

    def info(self, msg: str)  -> None: self._log("INFO",  msg)
    def warn(self, msg: str)  -> None: self._log("WARN",  msg)
    def error(self, msg: str) -> None: self._log("ERROR", msg)

    def screenshot(self, page: Any, name: str) -> str | None:
        try:
            path = self.run_dir / f"{name}.png"
            page.screenshot(path=str(path), full_page=True)
            self.screenshots.append(f"{name}.png")
            self.info(f"Screenshot saved: {name}.png")
            return f"{name}.png"
        except Exception as e:
            self.warn(f"Screenshot '{name}' failed: {e}")
            return None

    def write_result(self, result: dict) -> None:
        result["screenshots"] = self.screenshots
        result["timestamp"] = datetime.now().isoformat()
        (self.run_dir / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        (self.run_dir / "log.txt").write_text("\n".join(self._lines) + "\n", encoding="utf-8")
        self.info(f"Artifacts at: {self.run_dir}")


# ── Human behaviour ──────────────────────────────────────────
ADJACENT_KEYS: dict[str, str] = {
    "a":"s","b":"v","c":"x","d":"f","e":"w","f":"g","g":"h","h":"j",
    "i":"u","j":"k","k":"l","l":"k","m":"n","n":"b","o":"p","p":"o",
    "q":"w","r":"e","s":"a","t":"r","u":"y","v":"c","w":"q","x":"z",
    "y":"t","z":"x","A":"S","B":"V","C":"X","D":"F","E":"W","F":"G",
    "G":"H","H":"J","I":"U","J":"K","K":"L","L":"K","M":"N","N":"B",
    "O":"P","P":"O","Q":"W","R":"E","S":"A","T":"R","U":"Y","V":"C",
    "W":"Q","X":"Z","Y":"T","Z":"X","1":"2","2":"3","3":"4","4":"5",
    "5":"6","6":"7","7":"8","8":"9","9":"0","0":"9",
}

def rand(lo: float, hi: float) -> float:
    return random.uniform(lo, hi)

class HumanSession:
    def __init__(self) -> None:
        self._cnt   = 0
        self._stops = 0
        self._max_stops = random.choice([1, 2])
        self._typo  = False

    def before_field(self, thoughtful: bool = False) -> None:
        self._cnt += 1
        is_stop = self._stops < self._max_stops and (self._cnt in (3,8) or random.random() < 0.2)
        if is_stop:
            self._stops += 1
            time.sleep(rand(10, 20))
        is_reading = (self._cnt % 5 == 0) or (random.random() < 0.2)
        base = rand(5, 8) if is_reading else rand(2, 5)
        if thoughtful:
            base += rand(2, 4)
        time.sleep(base)

    def pause_between_sections(self, page: Any) -> None:
        self.move_to_neutral(page)
        time.sleep(rand(3, 6))

    def move_cursor_naturally(self, page: Any, tx: float, ty: float) -> None:
        try:
            page.mouse.move(tx, ty, steps=random.randint(15, 25))
        except Exception:
            pass

    def jiggle(self, page: Any, cx: float, cy: float) -> None:
        for _ in range(random.randint(2, 4)):
            try:
                page.mouse.move(cx + rand(-3,3), cy + rand(-3,3), steps=random.randint(3,6))
            except Exception:
                pass
            time.sleep(rand(0.04, 0.09))

    def hover_naturally(self, page: Any, locator: Any) -> tuple | None:
        try:
            locator.scroll_into_view_if_needed(timeout=5000)
        except Exception:
            pass
        try:
            box = locator.bounding_box()
            if not box:
                return None
            tx, ty = box["x"]+box["width"]/2, box["y"]+box["height"]/2
            self.move_cursor_naturally(page, tx, ty)
            self.jiggle(page, tx, ty)
            return tx, ty
        except Exception:
            return None

    def hover_and_click(self, page: Any, locator: Any) -> bool:
        try:
            self.hover_naturally(page, locator)
            time.sleep(rand(0.12, 0.25))
            locator.click(timeout=5000)
            return True
        except Exception:
            return False

    def move_to_neutral(self, page: Any) -> None:
        try:
            page.mouse.move(800+rand(-50,50), 350+rand(-50,50), steps=random.randint(10,20))
        except Exception:
            pass

    def smooth_scroll(self, page: Any, dy: float) -> None:
        chunks = max(1, round(abs(dy)/35))
        step = dy/chunks
        for _ in range(chunks):
            try:
                page.mouse.wheel(0, step)
            except Exception:
                pass
            time.sleep(rand(0.03, 0.07))

    def type_naturally(self, page: Any, locator: Any, text: str, prevent_typo: bool = False) -> None:
        try:
            self.hover_naturally(page, locator)
            time.sleep(rand(0.10, 0.20))
            locator.click(timeout=5000)
            time.sleep(rand(0.08, 0.16))
            should_typo = not self._typo and not prevent_typo and len(text) >= 6 and random.random() < 0.3
            typo_idx = random.randint(2, min(6, len(text)-2)) if should_typo else -1
            for i, ch in enumerate(text):
                if i == typo_idx:
                    page.keyboard.type(ADJACENT_KEYS.get(ch, "e"))
                    time.sleep(rand(0.18, 0.32))
                    page.keyboard.press("Backspace")
                    time.sleep(rand(0.12, 0.22))
                    self._typo = True
                page.keyboard.type(ch)
                time.sleep(rand(0.05, 0.15))
        except Exception:
            try:
                locator.fill(text)
            except Exception:
                pass

    def select_naturally(self, page: Any, locator: Any, options: list, answer: str) -> bool:
        al = answer.lower()
        opt = (
            next((o for o in options if o["value"] == answer), None)
            or next((o for o in options if o["label"].lower() == al), None)
            or next((o for o in options if al in o["label"].lower()), None)
            or (next((o for o in options if re.search(r"decline|not want|not wish|prefer not", o["label"], re.I)), None)
                if re.search(r"decline|not want|wish", al) else None)
        )
        if not opt:
            return False
        self.hover_naturally(page, locator)
        time.sleep(rand(0.8, 1.6))
        locator.select_option(value=opt["value"])
        return True

    def check_radio_naturally(self, page: Any, options: list, answer: str) -> bool:
        al = answer.lower()
        opt = (
            next((o for o in options if o["value"] == answer or o["label"].lower() == al), None)
            or next((o for o in options if al in o["label"].lower()), None)
        )
        if not opt:
            return False
        radio = page.locator(opt["selector"]).first
        self.hover_naturally(page, radio)
        time.sleep(rand(0.7, 1.5))
        try:
            radio.check()
        except Exception:
            radio.click()
        return True


# ── Form extraction JS (same as formExtractor.ts) ───────────
EXTRACT_FORM_JS = r"""(function(){
  function clean(s){return s.replace(/\(\s*(required|optional)\s*\)/gi,'').replace(/\s+/g,' ').replace(/\*/g,'').trim();}
  function sel(el){
    if(el.id) return '#'+CSS.escape(el.id);
    var n=el.getAttribute('name');
    if(n){var b=el.tagName.toLowerCase()+'[name="'+CSS.escape(n)+'"]';if(el.getAttribute('type')==='radio')return b+'[value="'+CSS.escape(el.value)+'"]';return b;}
    var path=[],node=el;
    while(node&&node!==document.body){var p=node.parentElement;if(!p)break;var i=Array.prototype.indexOf.call(p.children,node)+1;path.unshift(node.tagName.toLowerCase()+':nth-child('+i+')');node=p;}
    return path.join(' > ');
  }
  function lbl(el){
    var a=el.getAttribute('aria-label');if(a)return{text:clean(a),req:el.getAttribute('aria-required')==='true',opt:false};
    var lb=el.getAttribute('aria-labelledby');
    if(lb){var t=lb.split(/\s+/).map(function(id){var e=document.getElementById(id);return e?e.textContent:'';}).join(' ');if(t.trim())return{text:clean(t),req:/\*|\(required\)/i.test(t),opt:/\(optional\)/i.test(t)};}
    if(el.id){var l=document.querySelector('label[for="'+CSS.escape(el.id)+'"]');if(l){var r=l.textContent||'';return{text:clean(r),req:/\*|\(required\)/i.test(r),opt:/\(optional\)/i.test(r)};}}
    var wr=el.closest('label');if(wr){var r=wr.textContent||'';return{text:clean(r),req:/\*|\(required\)/i.test(r),opt:/\(optional\)/i.test(r)};}
    var node=el.parentElement;
    for(var d=0;node&&d<4;d++,node=node.parentElement){
      var sib=node.querySelectorAll('input,select,textarea');if(sib.length>1)continue;
      var le=node.querySelector('label,legend,[class*="label" i]');if(le){var r=le.textContent||'';if(r.trim())return{text:clean(r),req:/\*|\(required\)/i.test(r),opt:/\(optional\)/i.test(r)};}}
    var fb=el.getAttribute('placeholder')||el.getAttribute('name')||el.id||'';
    return{text:clean(fb),req:false,opt:false};
  }
  function typ(el){
    var tg=el.tagName.toLowerCase();if(tg==='textarea')return'textarea';if(tg==='select')return'select';if(tg!=='input')return null;
    var t=(el.getAttribute('type')||'text').toLowerCase();
    if(t==='email')return'email';if(t==='tel')return'tel';if(t==='url')return'url';
    if(t==='file')return'file';if(t==='radio')return'radio';if(t==='checkbox')return'checkbox';
    if(t==='text'||t==='number'||t==='search'||t==='password')return'text';return null;
  }
  function hid(el){
    if(el.getAttribute('type')==='hidden')return true;
    if(el.getAttribute('aria-hidden')==='true')return true;
    var s=window.getComputedStyle(el);return s.display==='none'||s.visibility==='hidden'||s.opacity==='0';
  }
  var root=document.querySelector('form')||document.querySelector('main')||document.body;
  if(!root)return[];
  var fields=[],elements=Array.from(root.querySelectorAll('input,select,textarea')),rg=new Map();
  for(var i=0;i<elements.length;i++){var el=elements[i];if(el instanceof HTMLInputElement&&el.type==='radio'&&!hid(el)){var k=el.name||sel(el);if(!rg.has(k))rg.set(k,[]);rg.get(k).push(el);}}
  for(var i=0;i<elements.length;i++){
    var el=elements[i];var ft=typ(el);if(!ft||ft==='radio')continue;if(hid(el)&&ft!=='file')continue;if(el instanceof HTMLButtonElement)continue;
    var _l=lbl(el);var req=(el.required||el.getAttribute('aria-required')==='true'||_l.req);
    var opts=[];
    if(el instanceof HTMLSelectElement){for(var j=0;j<el.options.length;j++){var o=el.options[j];if(o.disabled||(!o.value&&/select|choose/i.test(o.textContent||'')))continue;opts.push({value:o.value,label:clean(o.textContent||''),selector:'']);}}
    var id=el.id||'';if(id.startsWith('iti-'))continue;
    var rc=el.getBoundingClientRect();
    fields.push({label:_l.text,type:ft,name:el.getAttribute('name')||'',id:id,required:req&&!_l.opt,options:opts,selector:sel(el),currentValue:el instanceof HTMLInputElement&&el.type==='checkbox'?String(el.checked):(el.value||''),top:rc.top+window.scrollY});
  }
  var ent=Array.from(rg.entries());
  for(var i=0;i<ent.length;i++){
    var gk=ent[i][0],radios=ent[i][1],first=radios[0];
    var fr=first.getBoundingClientRect();var rt=fr.top+window.scrollY;
    var gl='',reqH=false,optH=false;
    var fs=first.closest('fieldset'),leg=fs&&fs.querySelector('legend');
    if(leg&&leg.textContent&&leg.textContent.trim()){gl=clean(leg.textContent);reqH=/\*|\(required\)/i.test(leg.textContent);optH=/\(optional\)/i.test(leg.textContent);}
    if(!gl){var _l2=lbl(first);gl=_l2.text;reqH=_l2.req;optH=_l2.opt;}
    var opts2=radios.map(function(r){var ol=r.value;if(r.id){var l=document.querySelector('label[for="'+CSS.escape(r.id)+'"]');if(l&&l.textContent&&l.textContent.trim())ol=clean(l.textContent);}else{var wr=r.closest('label');if(wr&&wr.textContent&&wr.textContent.trim())ol=clean(wr.textContent);}return{value:r.value,label:ol,selector:sel(r)};});
    var chk=radios.find(function(r){return r.checked;});
    fields.push({label:gl,type:'radio',name:gk,id:'',required:(radios.some(function(r){return r.required;})||reqH)&&!optH,options:opts2,selector:'input[type="radio"][name="'+CSS.escape(gk)+'"]',currentValue:chk?chk.value:'',top:rt});
  }
  fields.sort(function(a,b){return a.top-b.top;});
  return fields.map(function(f,idx){return Object.assign({},f,{index:idx});});
})();"""

def extract_form(page: Any) -> list:
    last_err = None
    for _ in range(3):
        try:
            page.wait_for_selector("input, select, textarea", timeout=15000)
            return page.evaluate(EXTRACT_FORM_JS)
        except Exception as e:
            last_err = e
            page.wait_for_timeout(1000)
    raise last_err or RuntimeError("extract_form failed")


# ── Field mapping ────────────────────────────────────────────
SYNONYMS: dict[str, list[str]] = {
    "firstName":   ["first name","given name","first","fname","forename"],
    "lastName":    ["last name","surname","family name","last","lname"],
    "fullName":    ["full name","name","your name"],
    "email":       ["email","e mail","email address","e-mail address"],
    "phone":       ["phone","phone number","mobile","mobile number","telephone","contact number","cell"],
    "location":    ["location","city","current location","address","location city","where are you located","where do you live"],
    "country":     ["country"],
    "linkedin":    ["linkedin","linkedin profile","linkedin url","linkedin profile url"],
    "portfolio":   ["website","portfolio","personal website","portfolio url","website url","personal site","homepage"],
    "github":      ["github","github profile","github url"],
    "resume":      ["resume","cv","resume cv","resume/cv","attach resume","upload resume","upload cv","attach cv","curriculum vitae"],
    "coverLetter": ["cover letter","coverletter","attach cover letter","upload cover letter"],
}

def norm_label(label: str) -> str:
    s = re.sub(r"\(\s*(required|optional)\s*\)", " ", label.lower(), flags=re.I)
    s = re.sub(r"[*:]", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def match_key(label: str):
    n = norm_label(label)
    if not n: return None
    for k, syns in SYNONYMS.items():
        if n in syns: return k
    for k, syns in SYNONYMS.items():
        for s in syns:
            if len(s) < 4: continue
            if re.search(rf"\b{re.escape(s)}\b", n): return k
    return None

def cand_val(key: str, c: dict):
    match key:
        case "firstName":   return c.get("firstName")
        case "lastName":    return c.get("lastName")
        case "fullName":    return f"{c.get('firstName','')} {c.get('lastName','')}".strip()
        case "email":       return c.get("email")
        case "phone":       return c.get("phone")
        case "location":    return c.get("location")
        case "country":
            parts = c.get("location","").split(",")
            return parts[-1].strip() if parts else c.get("location","")
        case "linkedin":    return c.get("linkedin")
        case "portfolio":   return c.get("portfolio")
        case "github":      return c.get("github")
        case "resume":      return c.get("resumePath")
        case "coverLetter": return None
    return None

def map_fields(fields: list, candidate: dict) -> list:
    mappings = []
    for f in fields:
        key = match_key(f.get("label","") or f.get("name",""))
        if not key:
            mappings.append({"field":f,"kind":"question"}); continue
        if key in ("resume","coverLetter") and f.get("type") != "file":
            mappings.append({"field":f,"kind":"question"}); continue
        val = cand_val(key, candidate)
        if val is None or val == "":
            mappings.append({"field":f,"kind":"skip","candidateKey":key,"skipReason":f'no value for "{key}"'}); continue
        mappings.append({"field":f,"kind":"candidate","candidateKey":key,"value":val})
    # fallback resume
    if not any(m.get("candidateKey")=="resume" for m in mappings):
        file_q = [m for m in mappings if m["field"].get("type")=="file" and m["kind"]=="question"]
        tgt = next((m for m in file_q if m["field"].get("required")), None) or (file_q[0] if file_q else None)
        if tgt:
            tgt.update({"kind":"candidate","candidateKey":"resume","value":candidate.get("resumePath")})
    # fallback coverLetter
    if not any(m.get("candidateKey")=="coverLetter" for m in mappings):
        rem = [m for m in mappings if m["field"].get("type")=="file" and m["kind"]=="question"]
        if rem:
            rem[0].update({"kind":"candidate","candidateKey":"coverLetter","value":None})
    return mappings


# ── Question resolver ────────────────────────────────────────
def resolve_question(field: dict, candidate: dict, job: dict) -> dict:
    label = field.get("label","").lower()
    ft    = field.get("type","")
    opts  = field.get("options",[])

    def pick_opt(*patterns):
        for p in patterns:
            o = next((x for x in opts if re.search(p, x["label"], re.I)), None)
            if o: return o.get("value") or o.get("label","")
        return None

    if re.search(r"authoriz|authoris|eligible|legally|work.*visa|visa.*work", label):
        auth = candidate.get("workAuthorization",{})
        if auth.get("authorized"):
            a = pick_opt(r"\byes\b|authorized|eligible|can|able")
            return {"status":"answered","answer": a or "Yes"}
        return {"status":"answered","answer":"No"}

    if re.search(r"sponsor|visa.*sponsor|require.*sponsor", label):
        needs = candidate.get("workAuthorization",{}).get("requiresSponsorship",False)
        a = pick_opt(r"\bno\b" if not needs else r"\byes\b")
        return {"status":"answered","answer": a or ("No" if not needs else "Yes")}

    if re.search(r"salary|compensation|expected.*pay|pay.*expect", label):
        return {"status":"skip","reason":"salary question - needs manual input"}

    if re.search(r"notice.*period|availability|start.*date|when.*start|available.*start", label):
        return {"status":"answered","answer":"2 weeks"}

    if re.search(r"years.*experience|experience.*years|how many years|yoe", label):
        exp = candidate.get("experienceYears",{})
        for skill, yrs in exp.items():
            if skill.lower() in label:
                if ft == "select":
                    for o in opts:
                        m = re.match(r"^(\d+)\s*[-to]+\s*(\d+)$", o["label"].strip(), re.I)
                        if m and int(m.group(1)) <= yrs <= int(m.group(2)):
                            return {"status":"answered","answer":o["value"]}
                return {"status":"answered","answer":str(yrs)}
        gen = exp.get("general", 2)
        if ft == "select":
            for o in opts:
                m = re.match(r"^(\d+)\s*[-to]+\s*(\d+)$", o["label"].strip(), re.I)
                if m and int(m.group(1)) <= gen <= int(m.group(2)):
                    return {"status":"answered","answer":o["value"]}
        return {"status":"answered","answer":str(gen)}

    if re.search(r"gender|pronouns|sex\b", label):
        a = pick_opt(r"decline|not wish|prefer not")
        return {"status":"answered","answer": a} if a else {"status":"skip","reason":"demographic"}

    if re.search(r"race|ethnicity|ethnic", label):
        a = pick_opt(r"decline|not wish|prefer not")
        return {"status":"answered","answer": a} if a else {"status":"skip","reason":"demographic"}

    if re.search(r"veteran|military", label):
        a = pick_opt(r"\bnot\b|not a veteran|not protected|decline")
        return {"status":"answered","answer": a} if a else {"status":"skip","reason":"veteran status"}

    if re.search(r"disabilit", label):
        a = pick_opt(r"no,? i|do not|not have|decline|not wish")
        return {"status":"answered","answer": a} if a else {"status":"skip","reason":"disability status"}

    if ft == "checkbox" and re.search(r"privacy|consent|agree|terms", label):
        if candidate.get("consents",{}).get("privacyPolicy"):
            return {"status":"answered","answer":"true"}

    if re.search(r"how.*hear|source|referral|find.*job|learn.*about", label):
        a = pick_opt(r"other|online|internet|job board|linkedin")
        return {"status":"answered","answer": a or "LinkedIn"}

    if re.search(r"why.*interested|why.*want|motivation|tell us about yourself|describe yourself", label):
        return {"status":"answered","answer": candidate.get("summary","Excited about this opportunity and believe my skills are an excellent match.")}

    return {"status":"skip","reason": f"unknown: {label[:60]}"}


# ── Field filler ─────────────────────────────────────────────
def fill_react_select(page: Any, locator: Any, field: dict, answer: str, human: HumanSession) -> dict:
    try:
        control = page.locator(".select__control").filter(has=locator).first
        if control.count() == 0:
            control = locator.locator('xpath=ancestor::*[contains(@class,"select__control") or contains(@class,"select-shell")]').first
        control.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        shell      = locator.locator('xpath=ancestor::*[contains(@class,"select-shell")]').first
        toggle_btn = shell.locator('button[aria-label="Toggle flyout"], button[class*="icon-button"]').first
        if toggle_btn.count() > 0:
            human.hover_and_click(page, toggle_btn)
        else:
            box = control.bounding_box()
            if box:
                cx = box["x"]+box["width"]-min(20,box["width"]*0.08)
                cy = box["y"]+box["height"]/2
                human.move_cursor_naturally(page, cx, cy)
                human.jiggle(page, cx, cy)
                page.mouse.click(cx, cy)
            else:
                control.click(force=True)
        page.wait_for_timeout(100)
        is_country = bool(re.search(r"country", field.get("label","")+field.get("name","")+field.get("selector",""), re.I))
        if is_country:
            try:
                human.type_naturally(page, locator, answer, prevent_typo=True)
                page.wait_for_timeout(100)
            except Exception: pass
        if is_country:
            option = page.locator(".select__option").filter(has_text=re.compile(rf"^{re.escape(answer)}\b", re.I)).first
        elif re.match(r"^\d+$", answer.strip()):
            num = int(answer.strip())
            opts = page.locator(".select__option")
            n = opts.count(); matched = -1
            for i in range(n):
                txt = opts.nth(i).inner_text().strip()
                m = re.match(r"^(\d+)\s*[-to]+\s*(\d+)$", txt, re.I)
                if m and int(m.group(1)) <= num <= int(m.group(2)): matched=i; break
                if txt == str(num): matched=i; break
            option = opts.nth(matched) if matched >= 0 else page.locator(".select__option", has_text=answer).first
        else:
            esc = re.escape(answer)
            exact = page.locator(".select__option").filter(has_text=re.compile(rf"(^|\b){esc}(\b|$)", re.I)).first
            option = exact if exact.count() > 0 else page.locator(".select__option", has_text=answer).first
        if option.count() > 0:
            human.hover_and_click(page, option)
            page.wait_for_timeout(400)
            return {"filled": True}
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        return {"filled": True}
    except Exception as e:
        return {"filled": False, "error": str(e).split("\n")[0]}

def fill_field(page: Any, field: dict, answer: str, human: HumanSession) -> dict:
    try:
        locator = page.locator(field["selector"]).first
        ft = field["type"]
        thoughtful = ft == "textarea" or len(answer) > 60 or bool(re.search(r"why|experience|describe|tell us|salary|notice", field.get("label",""), re.I))
        human.before_field(thoughtful)
        try:
            is_rs = locator.evaluate("(el) => Boolean(el.classList?.contains('select__input') || el.closest('.select-shell, .select__control, .select__container'))")
        except Exception:
            is_rs = False
        if is_rs:
            return fill_react_select(page, locator, field, answer, human)
        if ft in ("text","email","tel","url","textarea"):
            sensitive = ft in ("tel","email","url") or bool(re.search(r"phone|email|website|linkedin|url", field.get("label","")+field.get("name",""), re.I))
            human.type_naturally(page, locator, answer, prevent_typo=sensitive)
            return {"filled": True}
        elif ft == "select":
            ok = human.select_naturally(page, locator, field.get("options",[]), answer)
            return {"filled": ok} if ok else {"filled": False, "error": f'no option for "{answer}"'}
        elif ft == "radio":
            ok = human.check_radio_naturally(page, field.get("options",[]), answer)
            return {"filled": ok} if ok else {"filled": False, "error": f'no radio option for "{answer}"'}
        elif ft == "checkbox":
            if answer == "true":
                human.hover_and_click(page, locator)
            return {"filled": True}
        elif ft == "file":
            btn = page.locator('button:has-text("Attach"), [data-qa="btn-upload"]').first
            if btn.count() > 0: human.hover_naturally(page, btn)
            else: human.hover_naturally(page, locator.locator(".."))
            try:
                locator.set_input_files(answer)
            except Exception:
                try:
                    locator.locator("..").click()
                    locator.set_input_files(answer)
                except Exception: pass
            return {"filled": True}
        return {"filled": False, "skipped": f'unsupported type "{ft}"'}
    except Exception as e:
        return {"filled": False, "error": str(e).split("\n")[0]}


# ── Detection helpers ────────────────────────────────────────
def detect_challenge(page: Any) -> dict:
    try:
        return page.evaluate("""() => {
            var t=(document.body&&document.body.innerText||'').toLowerCase(),tl=document.title.toLowerCase();
            if(document.querySelector('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],iframe[src*="turnstile"]'))return{blocked:true,reason:'captcha iframe'};
            if(/verify you.?re human|prove you.?re not a robot|security check|access denied|bot detection/.test(t))return{blocked:true,reason:'captcha text'};
            if(/checking your browser|cloudflare ray id|ddos protection|cf_chl/.test(t+tl))return{blocked:true,reason:'cloudflare'};
            if(/403 forbidden|access denied|blocked|unusual traffic/.test(tl+t))return{blocked:true,reason:'403'};
            return{blocked:false};
        }""")
    except Exception:
        return {"blocked": False}

def is_greenhouse_page(page: Any) -> bool:
    try:
        return page.evaluate("""() => {
            var url=window.location.href,html=document.documentElement.innerHTML;
            return /greenhouse\\.io|job-boards\\.greenhouse/i.test(url)||/greenhouse/i.test(document.title)||
                   !!document.querySelector('[data-source="greenhouse"],form[action*="greenhouse"]')||
                   /greenhouse/i.test(html.slice(0,20000));
        }""")
    except Exception:
        return False

def detect_closed_job(page: Any) -> bool:
    try:
        return page.evaluate("""() => {
            var t=(document.body&&document.body.innerText||'').toLowerCase();
            return /this job (is|has been) (closed|filled|expired)|no longer accepting|position (is|has been) filled/.test(t);
        }""")
    except Exception:
        return False

def verify_resume_upload(page: Any, field: dict, filename: str) -> bool:
    try:
        return page.evaluate(f"""() => {{
            var n={json.dumps(filename)};
            if((document.body&&document.body.innerText||'').includes(n))return true;
            var inp=document.querySelectorAll('input[type="file"]');
            for(var i=0;i<inp.length;i++)if(inp[i].files&&inp[i].files.length>0)return true;
            var c=document.querySelectorAll('.upload-container,[data-qa="upload-container"],.filename,.file-name');
            for(var i=0;i<c.length;i++)if(c[i].textContent&&c[i].textContent.includes(n))return true;
            return false;
        }}""")
    except Exception:
        return False

def infer_section(field: dict, ck) -> str:
    if ck in ("firstName","lastName","fullName","email","phone","country","location"): return "Contact Information"
    if ck in ("resume","coverLetter") or field.get("type")=="file": return "Attachments"
    if ck in ("linkedin","portfolio","github"): return "Profiles & Links"
    if re.search(r"demographic|gender|race|veteran|disability", field.get("label",""), re.I): return "Demographics"
    return "Custom Questions"


# ── Main runner ──────────────────────────────────────────────
def run_application(candidate: dict, job: dict, headless: bool = False, dry_run: bool = True) -> dict:
    reporter = Reporter()
    result: dict = {
        "status":"unknown_error","jobUrl":job.get("application_url",""),
        "pageTitle":None,"fieldsDetected":0,"fieldsFilled":0,
        "missingFields":[],"unresolvedQuestions":[],"validationErrors":[],
        "resumeUploaded":False,"submitted":False,"requiresHumanReview":True,
        "screenshots":[],"timestamp":datetime.now().isoformat(),
    }
    human = HumanSession()

    def finalize(status: str, message=None) -> dict:
        result["status"] = status
        if message: result["message"] = message
        result["requiresHumanReview"] = status != "success"
        reporter.info(f"Final status: {status}" + (f" ({message})" if message else ""))
        reporter.write_result(result)
        return result

    from invisible_playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.firefox.launch(headless=headless)
        ctx     = browser.new_context(viewport={"width":1280,"height":900})
        page    = ctx.new_page()
        try:
            reporter.info("Starting Greenhouse application (invisible-playwright)")
            reporter.info(f"Job : {job.get('title')} @ {job.get('company')}")
            reporter.info(f"URL : {job.get('application_url')}")
            reporter.info(f"Mode: {'dry-run' if dry_run else 'SUBMIT ENABLED'}")

            resume = candidate.get("resumePath","")
            if not os.path.exists(resume):
                reporter.error(f"Resume not found: {resume}")
                return finalize("resume_missing", f"Resume not found: {resume}")

            reporter.info("Navigating...")
            try:
                page.goto(job["application_url"], wait_until="domcontentloaded", timeout=45000)
                try: page.wait_for_load_state("networkidle", timeout=15000)
                except Exception: pass
            except Exception as e:
                reporter.screenshot(page, "01-initial")
                return finalize("navigation_failed", str(e).split("\n")[0])

            result["pageTitle"] = page.title()
            reporter.info(f"Page: {result['pageTitle']}")

            c = detect_challenge(page)
            if c.get("blocked"):
                reporter.warn(f"Challenge: {c.get('reason')}")
                reporter.screenshot(page, "01-initial")
                return finalize("needs_user", f"NEEDS_USER: {c.get('reason')}")

            if not is_greenhouse_page(page):
                reporter.error("Not a Greenhouse page")
                reporter.screenshot(page, "01-initial")
                return finalize("unsupported_page","Not a Greenhouse application")

            if detect_closed_job(page):
                reporter.screenshot(page, "01-initial")
                return finalize("form_detection_failed","Job appears closed or expired")

            reporter.screenshot(page, "01-initial")

            try:
                fields = extract_form(page)
            except Exception as e:
                reporter.screenshot(page, "02-form-detected")
                return finalize("form_detection_failed", str(e).split("\n")[0])
            if not fields:
                reporter.screenshot(page, "02-form-detected")
                return finalize("form_detection_failed","No fields found")

            result["fieldsDetected"] = len(fields)
            reporter.info(f"Form: {len(fields)} fields")
            reporter.screenshot(page, "02-form-detected")

            mappings = map_fields(fields, candidate)
            cur_section = None

            for m in mappings:
                f     = m["field"]
                label = f.get("label") or f.get("name") or f.get("selector","")
                sect  = infer_section(f, m.get("candidateKey"))
                if cur_section is not None and cur_section != sect:
                    reporter.info(f'Section: {cur_section} → {sect}')
                    human.pause_between_sections(page)
                    human.smooth_scroll(page, 160)
                cur_section = sect

                mid = detect_challenge(page)
                if mid.get("blocked"):
                    reporter.screenshot(page,"challenge-detected")
                    return finalize("needs_user", f"NEEDS_USER: {mid.get('reason')}")

                if m["kind"] == "skip":
                    reporter.warn(f"{label} → skip ({m.get('skipReason','')})")
                    continue

                if m["kind"] == "candidate":
                    ck = m.get("candidateKey")
                    if ck == "coverLetter":
                        reporter.info(f"{label} → skip (no cover letter)")
                        continue
                    if ck == "resume":
                        fill = fill_field(page, f, resume, human)
                        if not fill.get("filled"):
                            reporter.screenshot(page,"03-filled")
                            return finalize("resume_upload_failed", fill.get("error","upload failed"))
                        fname = os.path.basename(resume)
                        result["resumeUploaded"] = verify_resume_upload(page, f, fname)
                        if not result["resumeUploaded"]:
                            reporter.screenshot(page,"03-filled")
                            return finalize("resume_upload_failed","Upload not reflected")
                        result["fieldsFilled"] += 1
                        reporter.info("Resume ✓")
                        continue
                    fill = fill_field(page, f, m.get("value",""), human)
                    if fill.get("filled"):
                        result["fieldsFilled"] += 1
                        reporter.info(f"{label} → {m.get('value','')[:40]}")
                    else:
                        reporter.warn(f"{label} → failed: {fill.get('error') or fill.get('skipped')}")
                    continue

                res = resolve_question(f, candidate, job)
                if res["status"] == "answered":
                    fill = fill_field(page, f, res["answer"], human)
                    if fill.get("filled"):
                        result["fieldsFilled"] += 1
                        reporter.info(f"{label} → answered: {res['answer'][:40]}")
                    else:
                        reporter.warn(f"{label} → fill failed: {fill.get('error') or fill.get('skipped')}")
                        result["unresolvedQuestions"].append(label)
                else:
                    reporter.warn(f"{label} → skip: {res.get('reason','')}")
                    result["unresolvedQuestions"].append(label)

            reporter.info(f"Done: {result['fieldsFilled']}/{result['fieldsDetected']} fields")
            reporter.screenshot(page, "03-filled")

            # Validation scan
            try:
                invalid = page.evaluate("""() => {
                    return Array.from(document.querySelectorAll(':invalid,[aria-invalid="true"]'))
                        .filter(el=>el.tagName!=='FIELDSET'&&el.tagName!=='FORM')
                        .map(el=>{
                            var l='';
                            if(el.id){var lb=document.querySelector('label[for="'+CSS.escape(el.id)+'"]');if(lb)l=lb.textContent?lb.textContent.trim():'';}
                            return l||el.getAttribute('placeholder')||el.name||el.id||el.tagName;
                        });
                }""")
                if invalid:
                    reporter.warn(f"Invalid fields: {invalid}")
                    result["validationErrors"].extend(invalid)
            except Exception: pass
            reporter.screenshot(page, "04-validation")

            status = ("validation_failed" if result["validationErrors"]
                      else "needs_review"    if (result["missingFields"] or result["unresolvedQuestions"])
                      else "ready_for_review")

            if dry_run:
                reporter.info("Dry-run: submission skipped")
            elif status != "ready_for_review":
                reporter.warn(f"Not submitting — status is '{status}'")
            else:
                reporter.info("Submitting...")
                try:
                    btn = page.locator('button[type="submit"],input[type="submit"],button:has-text("Submit")').first
                    human.hover_and_click(page, btn)
                    try: page.wait_for_url(re.compile(r"confirmation|thanks|submitted|success",re.I), timeout=25000)
                    except Exception: pass
                    try:
                        page.wait_for_function(
                            r"() => /thank you|application.{0,40}(submitted|received)|application confirmation|we'?ll be in touch|received your application/i.test(document.body?.innerText??'')",
                            timeout=25000)
                    except Exception: pass
                    page.wait_for_timeout(3000)

                    is_ok = page.evaluate("""() => {
                        var t=(document.body?.innerText??'').toLowerCase();
                        return /thank you|application.{0,40}(submitted|received)|application confirmation|we.?ll be in touch|received your application/.test(t)||/confirmation|thanks/i.test(window.location.href);
                    }""")
                    post = detect_challenge(page)
                    otp  = page.evaluate("""() => {
                        var t=(document.body?.innerText??'').toLowerCase();
                        return /verification code|verify your email|enter (the |your )?code|one-time code|security code|we sent a code/i.test(t)&&
                               !!document.querySelector('input[type="text"],input[type="tel"],input[inputmode="numeric"],input[autocomplete="one-time-code"]');
                    }""")

                    if post.get("blocked"):
                        status = "needs_user"
                        result["message"] = f"NEEDS_USER: post-submit challenge: {post.get('reason')}"
                        reporter.warn(result["message"])
                    elif otp:
                        status = "needs_user"
                        result["message"] = "NEEDS_USER: OTP requested"
                        reporter.warn(result["message"])
                    elif is_ok:
                        result["submitted"] = True; status = "success"
                        reporter.info("Application submitted ✓")
                    else:
                        errs = page.evaluate("""() => {
                            return [...new Set(Array.from(document.querySelectorAll('.error,[class*="error" i],[aria-invalid="true"]')).map(e=>e.textContent?.trim()).filter(Boolean))];
                        }""")
                        if errs:
                            status = "validation_failed"
                            reporter.error(f"Blocked by validation: {', '.join(errs)}")
                        else:
                            result["submitted"] = True; status = "success"
                            reporter.info("Submitted ✓")
                except Exception as e:
                    status = "submission_failed"
                    reporter.error(f"Submission error: {str(e).split(chr(10))[0]}")

            reporter.screenshot(page, "05-final")
            time.sleep(4 if not headless else 0.5)
            return finalize(status)

        except Exception as e:
            msg = str(e).split("\n")[0]
            reporter.error(f"Unhandled: {msg}")
            try: reporter.screenshot(page, "error")
            except Exception: pass
            return finalize("unknown_error", msg)
        finally:
            try: browser.close()
            except Exception: pass


# ── Entry point ──────────────────────────────────────────────
if __name__ == "__main__":
    root  = Path(__file__).parent
    cp    = root / CAND_FILE
    jp    = root / JOB_FILE
    if not cp.exists(): print(f"[ERROR] {cp} not found"); sys.exit(1)
    if not jp.exists(): print(f"[ERROR] {jp} not found"); sys.exit(1)

    candidate = json.loads(cp.read_text(encoding="utf-8"))
    job       = json.loads(jp.read_text(encoding="utf-8"))

    rp = candidate.get("resumePath","")
    if rp.startswith("./"): candidate["resumePath"] = str(root / rp[2:])

    print(f"[INFO] Candidate : {candidate.get('firstName')} {candidate.get('lastName')}")
    print(f"[INFO] Job       : {job.get('title')} @ {job.get('company')}")
    print(f"[INFO] URL       : {job.get('application_url')}")
    print(f"[INFO] Headless  : {HEADLESS}")
    print(f"[INFO] Dry-run   : {DRY_RUN}")
    print()

    result = run_application(candidate, job, headless=HEADLESS, dry_run=DRY_RUN)
    print()
    print(json.dumps(result, indent=2))
    sys.exit(0 if result["status"] in ("success","ready_for_review","needs_review") else 1)
