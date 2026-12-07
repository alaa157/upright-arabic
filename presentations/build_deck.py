from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pathlib import Path
OUT=Path('/workspace/upright-arabic/presentations'); OUT.mkdir(exist_ok=True)
prs=Presentation(); prs.slide_width=Inches(13.333); prs.slide_height=Inches(7.5)
BG=RGBColor(9,17,31); PANEL=RGBColor(17,31,51); PANEL2=RGBColor(22,42,65)
WHITE=RGBColor(242,247,252); MUTED=RGBColor(163,180,198); CYAN=RGBColor(46,212,200)
BLUE=RGBColor(76,142,255); AMBER=RGBColor(255,190,92); RED=RGBColor(255,112,125); GREEN=RGBColor(106,220,164)
def tb(s,x,y,w,h,t,z=18,c=WHITE,b=False,a=PP_ALIGN.LEFT):
 q=s.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h)); f=q.text_frame; f.clear(); f.word_wrap=True
 f.margin_left=Inches(.04); f.margin_right=Inches(.04); f.margin_top=Inches(.02); f.margin_bottom=Inches(.02); f.vertical_anchor=MSO_ANCHOR.MIDDLE
 p=f.paragraphs[0]; p.alignment=a; r=p.add_run(); r.text=t; r.font.name='Aptos'; r.font.size=Pt(z); r.font.bold=b; r.font.color.rgb=c
 return q
def box(s,x,y,w,h,c=PANEL,edge=None):
 q=s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,Inches(x),Inches(y),Inches(w),Inches(h)); q.fill.solid(); q.fill.fore_color.rgb=c
 if edge: q.line.color.rgb=edge
 else: q.line.fill.background()
 try:q.adjustments[0]=.12
 except:pass
 return q
def dot(s,x,y,d,c):
 q=s.shapes.add_shape(MSO_SHAPE.OVAL,Inches(x),Inches(y),Inches(d),Inches(d)); q.fill.solid(); q.fill.fore_color.rgb=c; q.line.fill.background(); return q
def ln(s,x,y,X,Y,c=CYAN,w=2):
 q=s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT,Inches(x),Inches(y),Inches(X),Inches(Y)); q.line.color.rgb=c; q.line.width=Pt(w)
def note(s,t):
 try:s.notes_slide.notes_text_frame.text=t
 except:pass
def base(title,kicker,n):
 s=prs.slides.add_slide(prs.slide_layouts[6]); s.background.fill.solid(); s.background.fill.fore_color.rgb=BG
 box(s,.48,.48,.08,.48,CYAN); tb(s,.72,.43,8,.28,kicker.upper(),10,CYAN,True); tb(s,.72,.82,11.8,.58,title,28,WHITE,True); tb(s,12.15,7.05,.6,.2,f'{n:02d} / 05',9,MUTED,True,PP_ALIGN.RIGHT); return s
# 1 cover
s=prs.slides.add_slide(prs.slide_layouts[6]); s.background.fill.solid(); s.background.fill.fore_color.rgb=BG
dot(s,9.1,.75,3.2,PANEL2); dot(s,9.65,1.3,2.1,BG); dot(s,10.28,1.94,.84,CYAN)
dot(s,10.38,2.35,.64,BLUE); ln(s,10.7,2.8,10.7,4.25,WHITE,5); ln(s,10.7,3.2,10.02,3.78,CYAN,4); ln(s,10.7,3.2,11.38,3.78,CYAN,4); ln(s,10.7,4.2,10.18,5.18,WHITE,4); ln(s,10.7,4.2,11.22,5.18,WHITE,4); ln(s,9.25,5.35,12,5.35,MUTED,1)
tb(s,.9,1,7,.35,'COMPUTER VISION  •  DIGITAL WELLNESS',11,CYAN,True); tb(s,.9,1.75,6.8,1.2,'UPRIGHT',48,WHITE,True)
tb(s,.94,3.02,6.2,1.05,'A smarter way to build\nhealthier screen habits.',25,MUTED)
box(s,.95,4.55,4.8,.68,PANEL); dot(s,1.18,4.76,.24,CYAN); tb(s,1.55,4.64,4,.48,'Real-time posture awareness',15,WHITE,True)
tb(s,.95,6.82,6,.25,'PROJECT OVERVIEW  |  FIVE-SLIDE PRESENTATION',9,MUTED,True); tb(s,12.1,7.05,.6,.2,'01 / 05',9,MUTED,True,PP_ALIGN.RIGHT)
note(s,'Introduce UPRIGHT as an Arabic-first, browser-based posture and screen-habit assistant. It uses a webcam and on-device computer vision to provide awareness and reminders. It is a wellness aid, not a medical diagnostic tool.')
# 2 problem
s=base('The problem is easy to overlook','01  /  WHY IT MATTERS',2)
tb(s,.82,1.65,5.25,.8,'Hours at a screen can turn small habits\ninto persistent discomfort.',22,WHITE,True)
tb(s,.84,2.65,4.85,.75,'People often notice their posture only after they feel tired, tense, or uncomfortable.',15,MUTED)
cards=[('01','Unnoticed posture drift','Head-forward position, slouching, or leaning can become habitual.',RED),('02','Long uninterrupted sessions','Without a prompt, it is easy to stay seated for extended periods.',AMBER),('03','Screen-related eye habits','Focused screen time can mean fewer breaks and less frequent blinking.',BLUE)]
for i,(n,h,b,c) in enumerate(cards):
 x=.82+i*4.12; box(s,x,4,3.78,1.82); tb(s,x+.22,4.18,.6,.35,n,12,c,True); tb(s,x+.22,4.58,3.3,.4,h,16,WHITE,True); tb(s,x+.22,5.04,3.28,.65,b,12,MUTED)
box(s,.82,6.18,11.9,.48,PANEL2); tb(s,1.05,6.18,11.4,.48,'The opportunity: turn posture awareness into a simple, timely feedback loop.',14,CYAN,True)
note(s,'Frame the problem as a behavior and awareness gap, not a claim that the product prevents or treats disease. Ergonomics guidance from EU-OSHA can support the background research. Explain that screen users may not notice gradual posture changes or remember to take breaks.')
# 3 solution
s=base('Meet UPRIGHT: personalized, real-time feedback','02  /  THE SOLUTION',3)
tb(s,.84,1.62,5,.72,'Calibrate once. Monitor continuously.\nNudge when a pattern persists.',21,WHITE,True)
tb(s,.86,2.55,4.9,.8,'The app learns a user-specific upright baseline, then compares live measurements against it.',14,MUTED)
steps=[('1','Calibrate','Sit comfortably upright for a short baseline capture.'),('2','Analyze','Face and body landmarks are measured in the browser.'),('3','Remind','Gentle alerts highlight sustained deviations and break cues.')]
for i,(n,h,b) in enumerate(steps):
 y=3.62+i*.88; dot(s,.9,y+.08,.42,CYAN if i==0 else PANEL2); tb(s,.9,y+.08,.42,.42,n,12,BG if i==0 else CYAN,True,PP_ALIGN.CENTER); tb(s,1.5,y,1.5,.32,h,14,WHITE,True); tb(s,3,y-.02,2.9,.58,b,11,MUTED)
box(s,6.35,1.72,6,4.95); tb(s,6.72,1.98,4.6,.35,'LIVE POSTURE SNAPSHOT',10,CYAN,True); box(s,6.75,2.55,3.15,2.55,BG,PANEL2)
dot(s,8.02,2.85,.52,BLUE); ln(s,8.28,3.38,8.28,4.45,WHITE,4); ln(s,8.28,3.68,7.65,4.15,CYAN,3); ln(s,8.28,3.68,8.91,4.15,CYAN,3); ln(s,8.28,4.42,7.82,4.95,WHITE,3); ln(s,8.28,4.42,8.74,4.95,WHITE,3); ln(s,7.1,4.98,9.55,4.98,MUTED,1)
tb(s,10.15,2.55,1.8,.28,'POSTURE STATUS',9,MUTED,True); dot(s,10.18,2.98,.18,GREEN); tb(s,10.5,2.91,1.45,.3,'On track',14,GREEN,True)
for j,(lab,val) in enumerate([('Head angle','Aligned'),('Shoulders','Level'),('Screen distance','OK')]):
 yy=3.55+j*.62; ln(s,10.15,yy-.04,11.9,yy-.04,PANEL2,1); tb(s,10.15,yy,1.05,.3,lab,9,MUTED); tb(s,11.18,yy,.8,.3,val,10,WHITE,True,PP_ALIGN.RIGHT)
tb(s,6.75,5.55,5.15,.62,'Illustrative interface concept — not a live application screenshot.',10,MUTED)
note(s,'Explain the differentiator: personalized calibration avoids relying only on one universal posture coordinate. The interface snapshot is illustrative, not a captured product screen. Reminders are configurable and the app provides wellness guidance rather than diagnosis.')
# 4 pipeline
s=base('From webcam frames to useful reminders','03  /  HOW IT WORKS',4)
tb(s,.84,1.55,10.8,.5,'A lightweight, browser-side pipeline turns visual landmarks into posture signals.',16,MUTED)
nodes=[(.82,'1','WEBCAM','Live video frames',BLUE),(3.28,'2','MEDIAPIPE','Face + pose landmarks',CYAN),(5.74,'3','METRICS','Angles, distances, ratios',BLUE),(8.2,'4','BASELINE','Compare to calibration',CYAN),(10.66,'5','FEEDBACK','Visual + audio nudges',GREEN)]
for x,n,h,b,c in nodes:
 box(s,x,2.75,1.85,1.72,PANEL,PANEL2); dot(s,x+.16,2.93,.34,c); tb(s,x+.16,2.93,.34,.34,n,10,BG,True,PP_ALIGN.CENTER); tb(s,x+.16,3.42,1.55,.3,h,11,WHITE,True); tb(s,x+.16,3.82,1.55,.48,b,10,MUTED)
for x in [2.72,5.18,7.64,10.1]:ln(s,x,3.6,x+.48,3.6,CYAN,2)
box(s,.82,5.15,5.72,1.2,PANEL2); tb(s,1.08,5.34,2,.3,'TECH STACK',10,CYAN,True); tb(s,1.08,5.72,5,.4,'TypeScript  •  MediaPipe Tasks Vision  •  Browser APIs',12,WHITE,True)
box(s,6.82,5.15,5.72,1.2,PANEL2); tb(s,7.08,5.34,2,.3,'PRIVACY BY DESIGN',10,GREEN,True); tb(s,7.08,5.72,5,.4,'Inference runs locally in the browser; camera frames are not uploaded by the app.',11,WHITE,True)
note(s,'The code uses MediaPipe Face Landmarker and Pose Landmarker in VIDEO mode, prefers GPU and falls back to CPU, derives scale-aware measurements, and compares them with a three-second user calibration. Inference runs in the browser. A posture baseline is saved in browser LocalStorage.')
# 5 impact
s=base('A practical assistant, with room to grow','04  /  VALUE & ROADMAP',5)
tb(s,.85,1.58,5.3,.45,'WHAT MAKES UPRIGHT DISTINCT',11,CYAN,True)
benefits=[('Personalized','A per-user baseline adapts to individual proportions and camera setup.'),('Broad awareness','Tracks posture, sitting duration, blinking, and screen breaks.'),('Privacy-first','Video analysis is performed locally in the browser.'),('Arabic-first','Designed to make posture support more accessible to Arabic speakers.')]
for i,(h,b) in enumerate(benefits):
 yy=2.15+i*.91; dot(s,.9,yy+.05,.24,[CYAN,BLUE,GREEN,AMBER][i]); tb(s,1.3,yy,1.55,.3,h,13,WHITE,True); tb(s,2.85,yy-.02,3,.55,b,10,MUTED)
box(s,6.45,1.72,5.9,4.72); tb(s,6.82,2.02,4.8,.35,'NEXT: VALIDATE & IMPROVE',11,CYAN,True)
road=[('1','Measure accuracy','Test landmark stability across lighting, devices, and camera angles.'),('2','Evaluate experience','Run usability sessions with Arabic-speaking users.'),('3','Prove the value','Compare reminder usefulness and sustained engagement over time.')]
for i,(n,h,b) in enumerate(road):
 yy=2.72+i*1.08; dot(s,6.86,yy,.4,PANEL2); tb(s,6.86,yy,.4,.4,n,11,CYAN,True,PP_ALIGN.CENTER); tb(s,7.45,yy-.02,4.15,.3,h,13,WHITE,True); tb(s,7.45,yy+.34,4.15,.48,b,10,MUTED)
box(s,.85,6.25,11.5,.5,PANEL2); tb(s,1.08,6.25,10.95,.5,'UPRIGHT  |  Build awareness. Encourage better habits. Keep the user in control.',13,WHITE,True,PP_ALIGN.CENTER)
note(s,'Close by positioning UPRIGHT as a practical wellness assistant. The roadmap is proposed future work, not completed functionality. Recommend empirical validation of detection accuracy and user outcomes before making efficacy claims. Do not present the project as a medical device.')
prs.core_properties.title='UPRIGHT — Project Overview'; prs.core_properties.subject='Five-slide academic project presentation'; prs.core_properties.author='UPRIGHT Project'
p=OUT/'upright-project-overview.pptx'; prs.save(p); print(p); print(f'{len(prs.slides)} slides created')
