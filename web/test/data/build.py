"""Datos de PRUEBA: convierte el extracto OSM de Leipzig (ODbL, repo GraphHopper) en teselas con el
esquema OpenMapTiles y en un grafo de calles, trasladado a Madrid y con nombres en español.
Solo se usa para ver el estilo del mapa y simular recorridos; no forma parte de la app."""
import osmium, shapely, shapely.wkb as wkb, shapely.ops, math, json, os, sys, hashlib, collections, time
import numpy as np, mapbox_vector_tile as mvt
from shapely.strtree import STRtree
SRC=sys.argv[1] if len(sys.argv)>1 else 'leipzig_germany.osm.pbf'
OUT=sys.argv[2] if len(sys.argv)>2 else os.path.dirname(os.path.abspath(__file__))
def merc(lon,lat):
    s=math.sin(math.radians(lat)); return (lon/360+0.5, 0.5-math.log((1+s)/(1-s))/(4*math.pi))
ax,ay=merc(12.3747,51.3402); bx,by=merc(-3.7038,40.4168); DX,DY=bx-ax,by-ay
def unmerc(x,y):
    return (x*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*y)))))
def shift_arr(c):
    lon=c[:,0]; s=np.sin(np.radians(c[:,1]))
    return np.column_stack([lon/360+0.5+DX, 0.5-np.log((1+s)/(1-s))/(4*math.pi)+DY])
def h(s,n): return int(hashlib.md5(s.encode()).hexdigest()[:8],16)%n
N1=['de Alcalá','Mayor','del Prado','de Goya','de Serrano','de la Princesa','de Atocha','de Bravo Murillo','de la Constitución','de América','de Andalucía','del Doctor Fleming','de Ramón y Cajal','de Santa Engracia','de Fuencarral','de Hortaleza','de San Bernardo','de Embajadores','de Toledo','de Segovia','de los Reyes Católicos','de Cervantes','de Lope de Vega','de Quevedo','de Velázquez','de Murillo','de Zurbano','de Génova','de Almagro','de Eloy Gonzalo','de Cea Bermúdez','de Alberto Aguilera','de Méndez Álvaro','de Santa María de la Cabeza','del General Ricardos','de la Albufera','de Arturo Soria','de Menéndez Pelayo','del Doctor Esquerdo','de Narváez','de Ibiza','de O’Donnell','de Orense','de Raimundo Fernández Villaverde','de Cuatro Caminos','de la Castellana','de los Olmos','del Olivar','de la Fuente','de las Delicias','de la Chopera','de Antonio López','de Marcelo Usera','de los Molinos','del Pinar','de la Dehesa','de las Acacias','de San Isidro','de la Ribera','de los Artesanos','del Ferrocarril','de la Estación','de Lavapiés','del Amparo','de la Encomienda','de Santa Isabel','de las Huertas','del León','de Jesús','de Moratín','de las Infantas','de Barquillo','de Pelayo','de Gravina','de Luchana','de Covarrubias','de Trafalgar','de Olavide','de Galileo','de Guzmán el Bueno','de Fernando el Católico','de Isaac Peral','de Juan Bravo','de Diego de León','de Francisco Silvela','de Cartagena','de López de Hoyos','de Clara del Rey','de Príncipe de Vergara','de Costa Rica','de Víctor Andrés Belaunde']
BAR=['Chamberí','Salamanca','Retiro','Arganzuela','Tetuán','Chamartín','Moncloa','La Latina','Carabanchel','Usera','Vallecas','Moratalaz','Vicálvaro','Hortaleza','Barajas','Aravaca','El Pardo','Mirasierra','Las Tablas','Valdebebas','Pueblo Nuevo','Canillejas','San Blas','Lavapiés','Malasaña','Chueca','La Elipa','Prosperidad','Argüelles','Delicias','Legazpi','Orcasitas','Villaverde','Aluche','Las Águilas','Campamento','Pozuelo','Coslada','Getafe','Leganés','Alcorcón','Móstoles','Alcobendas','Majadahonda','Las Rozas','Rivas','Mejorada','Torrejón','San Fernando','Boadilla']
PN={'restaurant':['Restaurante El Olivo','Casa Amparo','La Tahona de Julia','Mesón del Puerto','Taberna Las Parras','Asador Monte Alto','El Rincón de Inés'],'cafe':['Cafetería La Plaza','Café Alborada','Café del Tránsito','La Cucharilla'],'bar':['Bar Los Arcos','La Vermutería','Bar El Andén'],'pub':['La Bodeguilla'],'fast_food':['Bocatería Paco','Pizza Lunes','Kebab Estrella'],'pharmacy':['Farmacia Ruiz','Farmacia Central','Farmacia San Blas'],'supermarket':['Supermercado La Huerta','Súper Ahorro','Mercado Centro'],'bakery':['Panadería Trigo','Horno de Lola'],'bank':['Banco del Sur','Caja Norte'],'fuel':['Gasolinera Rápida','Estación Norte','Petróleos del Sur'],'hotel':['Hotel Mirador','Hotel Plaza Norte','Hostal Sol y Luna'],'school':['Colegio Miguel Hernández','IES Ramón Llull'],'kindergarten':['Escuela infantil Nubes'],'hospital':['Hospital del Norte','Hospital San Lucas'],'museum':['Museo de la Ciudad','Museo del Ferrocarril'],'theatre':['Teatro Principal'],'cinema':['Cines Avenida'],'parking':['Parking Centro'],'place_of_worship':['Parroquia de San Andrés','Iglesia de Santa Ana'],'attraction':['Mirador'],'clothes':['Moda Lucía'],'hairdresser':['Peluquería Marta'],'police':['Comisaría de Distrito'],'library':['Biblioteca Municipal'],'university':['Universidad Politécnica'],'post_office':['Correos'],'doctors':['Centro de salud'],'dentist':['Clínica dental Sanz'],'car_repair':['Talleres Gómez'],'stadium':['Estadio Municipal'],'playground':['Parque infantil'],'bus_stop':['Parada'],'tram_stop':['Parada'],'park':['Parque de la Alameda','Jardines del Río','Parque del Norte'],'station':['Estación Norte','Estación Sur']}
TYPES=['Calle']*12+['Avenida']*2+['Paseo','Camino','Travesía']
def street(n):
    if not n: return None
    l=n.lower(); k=h(n,10**6)
    t='Plaza' if 'platz' in l or 'markt' in l else 'Avenida' if 'allee' in l else 'Paseo' if 'ring' in l or 'promenade' in l or 'ufer' in l else 'Camino' if l.endswith('weg') else 'Puente' if 'brücke' in l else TYPES[k%len(TYPES)]
    return f"{t} {N1[(k//31)%len(N1)]}"
def ref(r,cls):
    if not r: return None
    r=r.split(';')[0].strip(); d=''.join(c for c in r if c.isdigit())
    if not d: return None
    if cls.startswith('motorway'): return {'9':'A-4','14':'M-40','38':'A-3','143':'M-50'}.get(d,'A-'+d)
    if r.startswith('B'): return {'2':'N-2','6':'A-6' if cls=='trunk' else 'N-6','87':'N-320','95':'A-42' if cls=='trunk' else 'N-401','181':'M-607','184':'N-501','186':'M-503'}.get(d,'N-'+d)
    if r.startswith('S'): return 'M-5'+d.zfill(2)[-2:]
    if r.startswith('E'): return 'E-90'
    return 'M-'+d[-4:]
DEST=['Valencia','Burgos','Zaragoza','Toledo','Badajoz','A Coruña','Córdoba','Aeropuerto','Centro ciudad','Móstoles','Alcalá de Henares','Getafe']
def dest(d): return ', '.join(dict.fromkeys(DEST[h(x.strip(),len(DEST))] for x in d.split(';')[:2])) if d else None
def pname(t,kind,oid): 
    L=PN.get(kind); return L[h(str(oid),len(L))] if L else (t.get('name') or '')
RC={'motorway':'motorway','motorway_link':'motorway','trunk':'trunk','trunk_link':'trunk','primary':'primary','primary_link':'primary','secondary':'secondary','secondary_link':'secondary','tertiary':'tertiary','tertiary_link':'tertiary','residential':'minor','unclassified':'minor','living_street':'minor','road':'minor','service':'service','track':'track','path':'path','footway':'path','cycleway':'path','steps':'path','pedestrian':'path','bridleway':'path'}
MINZ={'motorway':5,'trunk':6,'primary':8,'secondary':9,'tertiary':11,'minor':12,'service':13,'track':14,'path':14}
feats=collections.defaultdict(list)   # capa -> [(geom,props,minz)]
roads=[]; pois=[]; cams=[]; house=0
PCL={'pub':'beer','biergarten':'beer','nightclub':'bar','supermarket':'grocery','greengrocer':'grocery','marketplace':'grocery','hotel':'lodging','hostel':'lodging','guest_house':'lodging','kindergarten':'school','university':'college','college':'college','clothes':'clothing_store','doctors':'hospital','clinic':'hospital','car_repair':'car','post_office':'post','viewpoint':'attraction','artwork':'attraction','hairdresser':'shop','bus_stop':'bus','tram_stop':'railway','station':'railway','halt':'railway'}
fab=osmium.geom.WKBFactory()
def poi_of(t):
    for k in ('amenity','shop','tourism','leisure','railway','highway'):
        v=t.get(k)
        if not v: continue
        if k=='leisure' and v not in('playground','stadium','sports_centre','park'): continue
        if k=='railway' and v not in('station','halt','tram_stop'): continue
        if k=='highway' and v!='bus_stop': continue
        if k=='amenity' and v in('bench','waste_basket','vending_machine','post_box','parking_space','hunting_stand','parking_entrance','bicycle_parking','recycling','telephone','shelter','grit_bin','clock','charging_station' if False else '_'): continue
        return k,v
    return None
RANK={'hospital':10,'railway':15,'museum':20,'attraction':25,'college':25,'lodging':30,'fuel':30,'grocery':35,'pharmacy':40,'parking':60,'restaurant':50,'cafe':55,'bank':60,'school':60,'theatre':30,'cinema':30,'stadium':12}
t0=time.time()
fp=osmium.FileProcessor(SRC).with_areas().with_locations()
nodes_tags=0
for o in fp:
    t=o.tags
    if o.is_node():
        if not len(t): continue
        if t.get('highway')=='speed_camera': 
            cams.append((o.id,o.lon,o.lat,t.get('maxspeed')))
        if 'place' in t and 'name' in t:
            p=t['place']; n='Madrid' if t['name']=='Leipzig' else BAR[h(t['name'],len(BAR))]
            mz={'city':3,'town':7,'village':9,'suburb':11,'quarter':12,'neighbourhood':13,'hamlet':11}.get(p)
            if mz: feats['place'].append((shapely.Point(o.lon,o.lat),{'class':p,'name':n,'name:es':n,'rank':3 if p=='city' else 10+h(n,15)},mz))
        if 'addr:housenumber' in t: feats['housenumber'].append((shapely.Point(o.lon,o.lat),{'housenumber':t['addr:housenumber']},14))
        k=poi_of(t)
        if k:
            sub=k[1]; c=PCL.get(sub,sub if k[0]!='shop' or sub in('bakery','butcher') else 'shop'); n=pname(t,sub,o.id)
            if n:
                feats['poi'].append((shapely.Point(o.lon,o.lat),{'class':c,'subclass':sub,'name':n,'name:es':n,'rank':RANK.get(c,70)+h(str(o.id),40)},12 if RANK.get(c,99)<16 else 14))
                pois.append({'id':o.id,'type':'node','lon':o.lon,'lat':o.lat,'k':k[0],'v':sub,'name':n,'street':street(t.get('addr:street')),'num':t.get('addr:housenumber'),'tags':{a:t[a] for a in('opening_hours','phone','contact:phone','website','cuisine','wheelchair') if a in t}})
    elif o.is_way():
        hw=t.get('highway'); rw=t.get('railway'); ww=t.get('waterway')
        if not(hw or rw or ww): continue
        if hw and hw not in RC: continue
        try: g=wkb.loads(fab.create_linestring(o),hex=True)
        except Exception: continue
        if t.get('area')=='yes': continue
        if hw:
            c=RC[hw]; p={'class':c}
            if c=='path': p['subclass']=hw
            if hw.endswith('_link'): p['ramp']=1
            ow=t.get('oneway'); rb=t.get('junction') in('roundabout','circular')
            one=1 if ow in('yes','1','true') or rb or (c=='motorway' and ow!='no') else -1 if ow=='-1' else 0
            if one: p['oneway']=one
            br='tunnel' if t.get('tunnel') not in(None,'no') else 'bridge' if t.get('bridge') not in(None,'no') else None
            if br: p['brunnel']=br
            if 'layer' in t and t['layer'].lstrip('-').isdigit(): p['layer']=int(t['layer'])
            if t.get('service'): p['service']=t['service']
            n=street(t.get('name')); r=ref(t.get('ref'),hw)
            feats['transportation'].append((g,p,MINZ[c]+(3 if p.get('ramp') else 0)))
            if n or r:
                q={'class':c}; 
                if n: q['name']=n
                if r: q['ref']=r; q['ref_length']=len(r); q['network']='road'
                feats['transportation_name'].append((g,q,max(6,MINZ[c])))
            acc=t.get('access') in('no','private') or t.get('motor_vehicle') in('no','private')
            roads.append({'id':o.id,'n':[x.ref for x in o.nodes],'c':[[round(x.lon,7),round(x.lat,7)] for x in o.nodes],'hw':hw,'name':n,'ref':r,'ow':one,'rb':rb,'ms':t.get('maxspeed'),'br':br,'acc':acc,'tl':t.get('turn:lanes') or t.get('turn:lanes:forward'),'dest':dest(t.get('destination')),'dref':t.get('destination:ref') and ref(t.get('destination:ref'),'motorway' if 'A' in t['destination:ref'] else 'primary'),'jr':t.get('junction:ref')})
        elif rw in('rail','light_rail','subway','tram'):
            feats['transportation'].append((g,{'class':'rail' if rw=='rail' else 'transit','subclass':rw,**({'brunnel':'tunnel'} if t.get('tunnel') else {}),**({'service':t['service']} if 'service' in t else {})},11 if rw=='rail' else 13))
        elif ww in('river','canal','stream','ditch','drain'):
            feats['waterway'].append((g,{'class':ww,'name':{'river':'Río Manzanares','canal':'Canal de Isabel II'}.get(ww,'')},9 if ww=='river' else 13))
    elif o.is_area():
        if not len(t): continue
        lay=None
        nat,lu,le=t.get('natural'),t.get('landuse'),t.get('leisure'); mz=10
        if t.get('building') and t['building']!='no':
            lv=t.get('building:levels','').split('.')[0]; hh=t.get('height','').replace('m','').strip()
            try: H=float(hh)
            except: H=int(lv)*3.3 if lv.isdigit() else {'garage':3,'garages':3,'shed':3,'church':22,'industrial':9,'house':8,'detached':8}.get(t['building'],10+h(str(o.orig_id()),9))
            lay=('building',{'render_height':round(H),'render_min_height':0},13)
        elif nat=='water' or lu in('reservoir','basin') or t.get('waterway')=='riverbank': lay=('water',{'class':'river' if t.get('water')=='river' or t.get('waterway') else 'lake'},8)
        elif nat=='wood' or lu=='forest': lay=('landcover',{'class':'wood','subclass':'wood'},8)
        elif le in('park','garden') or lu in('grass','meadow','village_green','recreation_ground') or nat in('grassland','scrub','heath') or le=='golf_course':
            s='park' if le=='park' else lu or nat or le; lay=('landcover',{'class':'grass','subclass':s},10 if le=='park' else 12)
        elif lu in('farmland','orchard','vineyard','allotments','farm'): lay=('landcover',{'class':'farmland','subclass':lu},9)
        elif nat in('sand','beach'): lay=('landcover',{'class':'sand','subclass':nat},12)
        elif lu in('residential','commercial','industrial','retail','railway','cemetery','military','quarry'): lay=('landuse',{'class':lu},9)
        elif t.get('amenity') in('school','university','hospital','college','kindergarten'): lay=('landuse',{'class':t['amenity']},12)
        elif le in('pitch','stadium','playground','track'): lay=('landuse',{'class':le},13)
        elif t.get('highway')=='pedestrian': lay=('transportation',{'class':'path','subclass':'pedestrian'},13)
        k=poi_of(t); g=None
        if lay or k:
            try: g=wkb.loads(fab.create_multipolygon(o),hex=True)
            except Exception: continue
        if lay: feats[lay[0]].append((g,lay[1],lay[2]))
        if k and (t.get('name') or k[1] in('fuel','parking','supermarket')):
            sub=k[1]; c=PCL.get(sub,sub if k[0]!='shop' or sub in('bakery','butcher') else 'shop'); n=pname(t,sub,o.orig_id())
            if n:
                pt=g.representative_point(); rk=RANK.get(c,70)
                feats['poi'].append((pt,{'class':c,'subclass':sub,'name':n,'name:es':n,'rank':rk+h(str(o.orig_id()),30)},12 if rk<16 else 14))
                pois.append({'id':o.orig_id(),'type':'way','lon':pt.x,'lat':pt.y,'k':k[0],'v':sub,'name':n,'street':street(t.get('addr:street')),'num':t.get('addr:housenumber'),'tags':{a:t[a] for a in('opening_hours','phone','contact:phone','website','cuisine','wheelchair') if a in t}})
print('leído',round(time.time()-t0),'s',{k:len(v) for k,v in feats.items()},'calles',len(roads),'radares',len(cams),flush=True)
def sh(lon,lat): x,y=merc(lon,lat); a,b=unmerc(x+DX,y+DY); return round(a,6),round(b,6)
for r in roads: r['c']=[sh(*c) for c in r['c']]
for p in pois: p['lon'],p['lat']=sh(p['lon'],p['lat'])
json.dump(roads,open(OUT+'/roads.json','w'),ensure_ascii=False); json.dump(pois,open(OUT+'/pois.json','w'),ensure_ascii=False)
json.dump([{'id':i,'lon':sh(a,b)[0],'lat':sh(a,b)[1],'ms':m} for i,a,b,m in cams],open(OUT+'/cams.json','w'))
# --- teselas
layers={}
for k,v in feats.items():
    gs=np.array([f[0] for f in v],dtype=object); gs=shapely.transform(gs,shift_arr)
    layers[k]=(gs,[f[1] for f in v],np.array([f[2] for f in v]),STRtree(gs))
bb=np.array([shapely.total_bounds(l[0]) for l in layers.values()]); X0,Y0,X1,Y1=bb[:,0].min(),bb[:,1].min(),bb[:,2].max(),bb[:,3].max()
lo=merc(12.179,51.459); hi=merc(12.6,51.227); X0,Y0,X1,Y1=lo[0]+DX,lo[1]+DY,hi[0]+DX,hi[1]+DY
cnt=0
for z in range(8,15):
    n=2**z
    for tx in range(int(X0*n),int(X1*n)+1):
        for ty in range(int(Y0*n),int(Y1*n)+1):
            b=0.02; x0,y0,x1,y1=(tx-b)/n,(ty-b)/n,(tx+1+b)/n,(ty+1+b)/n; box=shapely.box(x0,y0,x1,y1); enc=[]
            for name,(gs,ps,mz,tree) in layers.items():
                idx=tree.query(box); idx=idx[mz[idx]<=z]
                if not len(idx): continue
                idx=np.sort(idx); g=gs[idx]
                if z<14: g=shapely.simplify(g,0.6/(256*n),preserve_topology=False)
                g=shapely.clip_by_rect(g,x0,y0,x1,y1)
                g=shapely.transform(g,lambda c:np.column_stack([(c[:,0]*n-tx)*4096,(1-(c[:,1]*n-ty))*4096]))
                fs=[]
                for i,ge in zip(idx,g):
                    if ge is None or ge.is_empty: continue
                    if z<13 and ge.geom_type.endswith('Polygon') and ge.area<900: continue
                    if not ge.is_valid: ge=shapely.make_valid(ge)
                    if ge.geom_type=='GeometryCollection': continue
                    fs.append({'geometry':ge,'properties':ps[i],'id':int(i)+1})
                if fs: enc.append({'name':name,'features':fs})
            if not enc: continue
            d=f'{OUT}/tiles/{z}/{tx}'; os.makedirs(d,exist_ok=True)
            open(f'{d}/{ty}.pbf','wb').write(mvt.encode(enc,default_options={'extents':4096})); cnt+=1
    print('z',z,cnt,round(time.time()-t0),'s',flush=True)
