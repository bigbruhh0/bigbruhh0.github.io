"""Render deterministic Russian briefing diagrams. Requires Pillow; no site build step."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json, zipfile
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'demo-cases'; OUT.mkdir(exist_ok=True)
BG='#f5f7fb'; INK='#142033'; MUTED='#52617a'; BLUE='#2563eb'; GREEN='#16804a'; RED='#dc2626'; AMBER='#b77906'; LINE='#d6dfec'
FONT=Path('C:/Windows/Fonts/segoeui.ttf'); BOLD=Path('C:/Windows/Fonts/segoeuib.ttf')
def font(n=28,b=False): return ImageFont.truetype(str(BOLD if b else FONT),n)
def text(x,y,s,n=28,color=INK,b=False,w=None):
    words=s.split(); rows=[]; line=''
    for word in words:
        trial=(line+' '+word).strip()
        if w and D.textlength(trial,font=font(n,b))>w and line: rows.append(line); line=word
        else: line=trial
    rows.append(line)
    for row in rows: D.text((x,y),row,font=font(n,b),fill=color); y+=int(n*1.4)
    return y

def box(x,y,w,h,fill='white',border=LINE,r=18): D.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=fill,outline=border,width=2)
def arrow(x,y,x2,y2,color=BLUE):
    D.line((x,y,x2,y2),fill=color,width=5)
    import math
    a=math.atan2(y2-y,x2-x)
    D.polygon([(x2,y2),(x2-17*math.cos(a-.5),y2-17*math.sin(a-.5)),(x2-17*math.cos(a+.5),y2-17*math.sin(a+.5))],fill=color)
def cell(x,y,label,amount='',kind='reserve',size=100):
    fill,stroke={'reserve':('#e9f0ff',BLUE),'free':('white',LINE),'busy':('#e7eaf0','#a4adbc'),'placed':('#e5f5ec',GREEN),'removed':('#fff0ed',RED)}[kind]
    box(x,y,size,size,fill,stroke,10)
    text(x+10,y+12,label,22,stroke if kind!='free' else INK,True)
    if amount: text(x+10,y+55,amount,21,INK)
def note(x,y,s,w=440,color=MUTED): return text(x,y,s,25,color,w=w)
def card(x,y,w,h,title,sub=''):
    box(x,y,w,h);text(x+24,y+18,title,29,b=True,w=w-48)
    if sub: note(x+24,y+70,sub,w-48)

def base(num,title,subtitle,question):
    global IM,D
    IM=Image.new('RGB',(1600,1000),BG);D=ImageDraw.Draw(IM)
    text(56,28,'ALLURE  /  ВСТРЕЧА ПО ТЗ',21,BLUE,True)
    text(56,78,title,44,b=True,w=1488)
    text(56,150,subtitle,25,MUTED,w=1480)
    box(56,240,1488,478)
    box(56,750,1488,194,'#edf3ff','#c6d7fc')
    text(82,770,'СПРОСИТЬ ВЛАДЕЛЬЦА',20,BLUE,True)
    text(82,812,question,29,w=1432)
    text(56,961,f'{num:02d} / 09   •   Условный пример для обсуждения. Правило ещё не утверждено.',19,MUTED)

cases=[]
def save(num,slug,title):
    filename=f'{num:02d}-{slug}.png'; IM.save(OUT/filename,optimize=True)
    cases.append({'id':num,'title':title,'file':filename})

base(1,'Какие ячейки относятся к каждой зоне?','ТЗ задаёт приоритет зон, но не связывает их с буквами A–T.','Что означают числа 1–20 и 20–30? Какие адреса входят в каждую зону и куда относится граница 20?')
for i,(title,color) in enumerate([('1. Зона «1–20»',BLUE),('2. Зона «20–30»',AMBER),('3. Остальные',GREEN)]):
    x=90+i*500;card(x,286,460,330,title)
    text(x+24,366,'Адреса A–T: ?',32,color,True)
    for j in range(3):cell(x+24+j*132,440,chr(65+i*3+j)+'-?',kind='free',size=112)
text(94,650,'Приоритет: первая зона → вторая → остальные. Нужна карта, а не новый порядок.',25,MUTED)
save(1,'zones','Карта зон')

base(2,'Заказ вырос или уменьшился','Изначально 23 пробника: сразу закреплены три ячейки — 10 + 10 + 3.','Как добавляем ячейку при росте заказа? Когда освобождаем лишнюю при уменьшении, особенно если пробники уже разложены?')
text(86,278,'Стало 31',30,b=True);note(86,332,'Нужна ещё одна ячейка',210)
for j,q in enumerate([10,10,3]):cell(330+j*118,300,f'A-{j+1:02d}',str(q))
arrow(700,350,820,350)
for j,q in enumerate([10,10,10,1]):cell(870+j*128,300,f'{"A" if j<3 else "?"}-{j+1:02d}' if j<3 else 'Где?',str(q))
D.line((86,462,1514,462),fill=LINE,width=2)
text(86,505,'Стало 18',30,b=True);note(86,557,'Третья ячейка больше не нужна',210)
for j,q in enumerate([10,10,3]):cell(330+j*118,520,f'A-{j+1:02d}',str(q))
arrow(700,570,820,570)
for j,q in enumerate([10,8]):cell(870+j*128,520,f'A-{j+1:02d}',str(q))
cell(1126,520,'A-03','Снять?',kind='removed');note(1255,530,'А если в ней уже лежат пробники?',240)
save(2,'resize','Изменение резерва')

base(3,'Места есть, но они слишком далеко','Заказу на 30 пробников нужны 3 ячейки. Близкой группы нет ни в одной зоне.','Разрешаем три далёкие ячейки, используем резервную полку или останавливаем отливание до решения сотрудника?')
for i,label in enumerate(['A-01','J-24','T-48']):
 x=100+i*510;card(x,300,380,315,label,'Отдельное свободное место')
 for r in range(3):
  for c in range(5):
   xx=x+30+c*62;yy=430+r*50
   box(xx,yy,48,38,'#e7eaf0',LINE,4)
 cell(x+145,425,label,kind='free',size=100)
 if i<2: text(x+390,450,'···',39,MUTED)
text(110,651,'Между свободными местами — расстояние больше допустимого радиуса поиска.',26,RED)
save(3,'no-cluster','Нет подходящей группы')

base(4,'Что считаем соседними местами?','Два разных уточнения: границы секторов и связная цепочка ячеек.','Можно ли переходить через границу букв? Допускаем длинную цепочку соседей или нужна компактная группа вокруг одной точки?')
text(90,270,'Граница секторов',28,b=True)
cell(300,330,'A-04',kind='free',size=120);cell(440,330,'B-01',kind='free',size=120)
D.line((430,312,430,480),fill=RED,width=3);note(620,345,'На общей сетке эти ячейки соприкасаются. Так ли устроен реальный стол?',790)
D.line((90,494,1510,494),fill=LINE,width=2)
text(90,525,'Цепочка при радиусе 2',28,b=True)
for i,label in enumerate(['A-01','A-03','B-01','B-03']):
 cell(580+i*220,550,label,kind='free')
 if i<3:arrow(690+i*220,600,785+i*220,600);text(720+i*220,551,'2',24,BLUE)
note(90,578,'Каждый сосед близко, крайние места — далеко.',420)
save(4,'neighbours','Геометрия соседства')

base(5,'Два подходящих варианта и докладка','Отдельно выбираем первую группу и место для следующего пробника.','При равных условиях выбираем меньший адрес? После удаления пробника возвращаемся в старую ячейку или продолжаем активную?')
text(90,276,'Равноценные группы',28,b=True)
for x,label in [(480,'A-01'),(1040,'C-01')]:
 cell(x,315,label,kind='free');cell(x+118,315,label[:2]+'02',kind='free')
text(850,343,'или',30,MUTED)
D.line((90,460,1510,460),fill=LINE,width=2)
text(90,505,'Освободился слот',28,b=True)
cell(480,535,'A-01','9 / 10',kind='placed',size=120);cell(780,535,'A-02','4 / 10',kind='placed',size=120)
text(480,665,'Старая ячейка',22,MUTED);text(780,665,'Текущая активная',22,MUTED)
card(1110,532,360,125,'Новый пробник','В какую из двух ячеек?')
save(5,'tie-and-refill','Выбор места и докладка')

base(6,'Как различать заказы на резервной полке?','Полка пока не используется в прототипе. Обсуждаем её будущее устройство.','На полке один общий адрес или отдельные места? Как различать заказы и кто переносит их в обычные ячейки после освобождения?')
card(90,285,660,350,'Вариант А: общий адрес','На каждой наклейке — «Резервная полка»')
for i,label in enumerate(['№101','№102','№103']):
 box(125+i*200,430,170,130,'#fff8e6','#e4c47d');text(145+i*200,465,label,33,b=True)
D.line((120,585,710,585),fill=AMBER,width=8)
card(790,285,660,350,'Вариант Б: адресные места','На наклейке — конкретное место полки')
for i,label in enumerate(['R-01','R-02','R-03']):cell(825+i*200,430,label,['№101','№102','№103'][i],size=150)
text(95,666,'Обсуждаемая схема: вместимость и способ разделения заказов ещё нужно определить.',24,MUTED)
save(6,'reserve-shelf','Устройство резервной полки')

base(7,'Заказ нужно физически переместить','Уже напечатанные адреса сами по себе не меняются. Нужна явная операция.','Кто имеет право переназначать адрес? Переносим один пробник или весь заказ? Как подтверждаем перенос и обновляем наклейки?')
card(95,310,380,310,'1. Сейчас','Заказ №101 лежит здесь')
cell(225,430,'A-03','№101',kind='placed',size=120)
arrow(500,465,595,465)
card(620,310,380,310,'2. Перенос','Сотрудник забирает пробники')
text(655,485,'Кто подтверждает?',28,AMBER,True,w=310);note(655,540,'Наклейки и история адресов',300)
arrow(1025,465,1120,465)
card(1145,310,355,310,'3. Новое место','После физического переноса')
cell(1260,465,'B-07','№101',kind='placed',size=120)
save(7,'reassign','Явное переназначение')

base(8,'Заказ отменён, но пробники ещё в ячейке','Система может снять резерв раньше, чем сотрудник физически заберёт товар.','Кто и куда убирает пробники после отмены? Когда разрешаем отдавать эту ячейку другому заказу?')
card(95,310,390,320,'Было','Заказ №101 физически в ячейке')
cell(225,475,'A-03','№101',kind='placed',size=120)
arrow(505,470,605,470)
card(630,310,390,320,'Заказ отменили','Резерв снят, товар ещё здесь')
cell(760,475,'A-03','№101',kind='removed',size=120)
arrow(1040,470,1140,470,RED)
card(1165,310,340,320,'Новый заказ?','Система считает место свободным')
text(1192,480,'№202',44,RED,True);note(1192,550,'Риск смешать два заказа',285,RED)
save(8,'cancel','Отмена и физическое изъятие')

base(9,'Заказ застоялся или нет?','Один заказ, три даты. Условный порог отчёта — 30 дней.','От какой даты считаем застой? Докладка одного пробника обнуляет срок всего заказа? Кто получает отчёт и что должен сделать?')
D.line((220,435,1380,435),fill=LINE,width=8)
for x,title,days,col in [(150,'Назначили адрес','35 дней назад',BLUE),(650,'Разложили','32 дня назад',GREEN),(1150,'Доложили пробник','Вчера',AMBER)]:
 D.ellipse((x+120,412,x+166,458),fill=col)
 text(x-25,305,title,28,col,True,w=380);text(x-25,492,days,32,b=True,w=380)
text(150,610,'Вариант: считать от резерва',25,MUTED)
text(650,610,'Вариант: от раскладки',25,MUTED)
text(1150,610,'Вариант: от движения',25,MUTED)
save(9,'stale','Отчёт о застое')

(OUT/'cases.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2),encoding='utf-8')
with zipfile.ZipFile(OUT/'allure-demo-cases.zip','w',zipfile.ZIP_DEFLATED) as z:
 for c in cases:z.write(OUT/c['file'],c['file'])
print('Rendered',len(cases),'PNG images and ZIP')
