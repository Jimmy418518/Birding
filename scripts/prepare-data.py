"""Rebuild bundled public taxonomy; never copy personal observation sheets."""
import argparse,csv,json,pathlib,collections
import openpyxl
base=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('--reference',required=True,help='Workbook containing 郑四1505种 and 名录转换表')
p.add_argument('--ebird-csv',required=True,help='Complete English taxonomy CSV from the official eBird API')
p.add_argument('--ebird-zh-csv',required=True,help='Complete Chinese species taxonomy CSV from the official eBird API')
p.add_argument('--taxon-map',default=str(base/'research/ch4-to-ebird.json'))
a=p.parse_args()
w=openpyxl.load_workbook(a.reference,read_only=True,data_only=True)
br=[dict(code=str(r[0]),name=r[1],sci=r[2],en=r[3] or '',category='species') for r in list(w['郑四1505种'].values)[1:] if r[0] and r[1] and r[2]]
renames={r[1]:r[2] for r in list(w['名录转换表'].values)[1:] if r[1] and r[2]}
zh={r['SPECIES_CODE']:r for r in csv.DictReader(open(a.ebird_zh_csv,encoding='utf-8-sig'))}
rows=list(csv.DictReader(open(a.ebird_csv,encoding='utf-8-sig')))
assert len(rows)>17000 and len(zh)>11000,'Incomplete taxonomy transfer'
assert len({r['SPECIES_CODE'] for r in rows})==len(rows),'Duplicate codes'
assert rows[-1]['SCIENTIFIC_NAME']=='Aves sp.','Incomplete final record'
eb=[dict(code=r['SPECIES_CODE'],name=zh.get(r['SPECIES_CODE'],r)['COMMON_NAME'],sci=r['SCIENTIFIC_NAME'],en=r['COMMON_NAME'],category=r['CATEGORY']) for r in rows]
taxon_map=json.load(open(a.taxon_map));updates=json.load(open(base/'research/updates-2026.json'));taxon_map.update(updates['genericChanges']);taxon_map.update(updates['lumps']);review={}
for old,new in taxon_map.items():
 if isinstance(new,list):
  review[old.lower()]=[r['name'] for r in new]
  continue
 b=[t for t in br if t['sci']==old];e=[t for t in eb if t['sci']==new]
 if len(b)==1 and len(e)==1:
  e[0].setdefault('sciAliases',[]).append(old);e[0].setdefault('aliases',[]).append(b[0]['name'])
bybr={r['name']:r for r in br}
for old,new in renames.items():
 if new in bybr:bybr[new].setdefault('aliases',[]).append(old)
sci=collections.defaultdict(list)
for t in br:sci[t['sci'].lower()].append(t)
for t in eb:
 matches=sci[t['sci'].lower()]
 if len(matches)==1:t.setdefault('aliases',[]).extend([matches[0]['name'],*matches[0].get('aliases',[])])
data=dict(ebird=eb,reviewSplits=review,provenance='eBird/Clements v2026；郑四旧名与学名变更对照。名录下载于 2026-12-10。')
(base/'dist/data.js').write_text('const BIRD_DATA='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
(base/'research/data-provenance.json').write_text(json.dumps(dict(date='2026-12-10',version=2026,birdreportCount=len(br),renameCount=len(renames),ebirdCount=len(eb),ebirdChineseSpeciesCount=len(zh),sources=['https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=csv&locale=en','https://api.ebird.org/v2/ref/taxonomy/ebird?fmt=csv&locale=zh_SIM&cat=species','https://api.ebird.org/v2/ref/taxonomy/versions','https://github.com/CKRainbow/commonBird/blob/main/database/ch4_to_eb_taxon_map.json']),ensure_ascii=False,indent=2))
print(data['provenance'])
