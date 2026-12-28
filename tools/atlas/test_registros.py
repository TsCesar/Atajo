"""Pruebas de registros.py con filas como las que da cada servicio: python3 -m unittest tools/atlas/test_registros.py"""
import io, json, os, sys, unittest, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import registros as R

FSA_XML = ''.join(f'<a href="/api/open-data-files/FHRS{i}en-GB.xml">' for i in range(300, 640))


class Prueba(unittest.TestCase):
    def con(self, **r):
        """Contesta a cada dirección con lo que toque según un trozo suyo."""
        def baja(u, headers=None, n=5, t=300):
            for k, v in r.items():
                if k.replace('__', '/').replace('_', '-') in u or k in u:
                    return v if isinstance(v, bytes) else v.encode() if isinstance(v, str) else json.dumps(v).encode()
            raise AssertionError('no se esperaba ' + u)
        self.antes, R.baja = R.baja, baja
        R.time.sleep = lambda s: None
        self.addCleanup(lambda: setattr(R, 'baja', self.antes))

    def test_reino_unido(self):
        f = {'FHRSID': 1, 'BusinessName': 'THE RED LION', 'BusinessTypeID': 7843, 'AddressLine1': '12 High Street', 'AddressLine3': 'Leeds', 'PostCode': 'LS1 1AA', 'Geocode': {'Longitude': '-1.54', 'Latitude': '53.79'}}
        l = [f, {**f, 'FHRSID': 2, 'BusinessName': 'BOOTS LTD', 'BusinessTypeID': 4613}, {**f, 'FHRSID': 3, 'BusinessName': 'Mobile Van', 'BusinessTypeID': 7846}, {**f, 'FHRSID': 4, 'Geocode': None}, {**f, 'FHRSID': 5, 'BusinessName': 'Costa', 'BusinessTypeID': 1}]
        self.con(**{'open-data-files': {'FHRSEstablishment': {'EstablishmentCollection': l}}, 'open-data': FSA_XML})
        out = list(R.fsa(None))[:3]
        self.assertEqual([(p['name'], p['cat']) for p in out], [('The Red Lion', 'amenity:pub'), ('Boots', 'amenity:pharmacy'), ('Costa', 'amenity:cafe')])
        self.assertEqual((out[0]['addr'], out[0]['town'], out[0]['pc'], out[0]['at']), ('12 High Street', 'Leeds', 'LS1 1AA', [-1.54, 53.79]))
    def test_reino_unido_no_publica_medio_registro(self):
        self.con(**{'open-data': '<a href="/api/open-data-files/FHRS760en-GB.xml">'})
        with self.assertRaises(RuntimeError): list(R.fsa(None))

    def test_mexico(self):
        cab = 'ID,CLEE,NOM_ESTAB,RAZ_SOCIAL,CODIGO_ACT,TIPO_VIAL,NOM_VIAL,NUMERO_EXT,COD_POSTAL,MUNICIPIO,TELEFONO,WWW,LATITUD,LONGITUD,FECHA_ALTA\n'
        filas = ['1,a,TACOS EL GÜERO,,722514,CALLE,JUÁREZ,12,20000,AGUASCALIENTES,4491234567,WWW.TACOS.MX,21.88,-102.29,2010-07', '2,a,TIENDA DE ABARROTES SIN NOMBRE,,461110,,,,,,,,21.88,-102.29,2010-07', '3,a,PISCICULTURA,,112515,,,,,,,,21.88,-102.29,2025-05', '4,a,FARMACIA GUADALAJARA SA DE CV,,464111,,,0,,,,,21.88,-102.29,2025-05']
        b = io.BytesIO()
        with zipfile.ZipFile(b, 'w') as z: z.writestr('conjunto_de_datos/denue_inegi_01_.csv', (cab + '\n'.join(filas)).encode('latin1')); z.writestr('diccionario_de_datos/x.csv', b'')
        self.con(denue=b.getvalue()); out = {p['id']: p for p in R.denue(None)}
        self.assertEqual(sorted(out), ['den1', 'den4']); p = out['den1']
        self.assertEqual((p['name'], p['cat'], p['addr'], p['phone'], p['web'], p['date'], p['src']), ('Tacos el Güero', 'amenity:restaurant', 'Calle Juárez, 12', '+524491234567', 'www.tacos.mx', 202405, R.OTRAS))
        self.assertEqual(out['den4']['date'], 202505)

    def test_canada(self):
        loc = 'ID,VACANT_A_LOUER,NOM_ETAB,USAGE1,USAGE2,USAGE3,ADRESSE,LAT,LONG,ACCES_MOBILITE_REDUITE\n{c0-a},Non,SOARES ET FILS,Biens courants,Alimentation,Épicerie,130 avenue Duluth E,45.5,-73.5,Accès au niveau du sol\n{c0-b},Oui,Local vide,,,,x,45.5,-73.5,Non\n'
        ali = 'business_id,name,address,city,state,type,statut,date_statut,latitude,longitude\n142,"L\'EURO-MARCHE","10181 Boulevard Saint-Michel","Montréal-Nord","Québec","Boucherie-épicerie","Ouvert","20260108",45.57,-73.64\n127,"X CERRADO","1","Montréal","Q","Restaurant","Fermé","20031123",45.65,-73.58\n'
        self.con(**{'id=locaux': {'result': {'resources': [{'format': 'CSV', 'url': 'https://m/loc.csv'}]}}, 'id=etabl': {'result': {'resources': [{'format': 'CSV', 'url': 'https://m/ali.csv'}]}}, 'loc.csv': loc, 'ali.csv': ali,
                    'vancouver': [{'licencersn': '1', 'businesstradename': 'Medina Cafe', 'businesstype': 'Restaurant', 'house': '780', 'street': 'RICHARDS ST', 'geo_point_2d': {'lon': -123.1, 'lat': 49.28}}, {'licencersn': '2', 'businessname': '(Ana Pérez)', 'businesstype': 'Restaurant', 'geo_point_2d': {'lon': 1, 'lat': 1}}],
                    'calgary': [{'getbusid': '9', 'tradename': 'NAILS BY ANN', 'licencetypes': 'PERSONAL SERVICE (TATTOO)', 'address': '1 ST', 'point': {'coordinates': [-114, 51]}}, {'getbusid': '8', 'tradename': 'ACME', 'licencetypes': 'CONTRACTOR', 'point': {'coordinates': [-114, 51]}}]})
        self.assertEqual([(p['id'], p['name'], p['cat']) for p in R.canada(None)], [('mtlc0a', 'Soares Et Fils', 'shop:convenience'), ('mta142', "L'Euro-Marche", 'shop:butcher'), ('van1', 'Medina Cafe', 'amenity:restaurant'), ('cal9', 'Nails By Ann', 'shop:beauty')])

    def test_cataluna_y_aragon(self):
        self.con(**{'txvw': [{'codi_ens': '8', 'identificador': '1205', 'nom_ens': 'Ajuntament de Polinyà', 'descripcio_activitat': "BUGADERIA D'AUTOSERVEI", 'nom_comercial': 'DO LAUNDRY POLINYA', 'latitud': '41.55', 'longitud': '2.15', 'tipus_via': 'C', 'nom_via': 'ROMANÍ', 'numero_via': '021', 'codi_postal': '08213'}],
                    'nrmq': [{'establiment_codi': 'F08', 'establiment_nom': 'ISERN CARTRÓ, MARINA', 'tipus_establiment_nom': 'Farmàcia', 'telefon': '938439301', 'tipus_via_nom': 'AVINGUDA', 'via_nom': 'CATALUNYA', 'numero_via': '39', 'municipi_nom': 'LLIÇÀ DE VALL', 'longitud': '2.23', 'latitud': '41.58'}],
                    'resource_id=67': 'signatura,estado,fecha_baja,nombre_establecimiento,direccion_establecimiento,localidad_establecimiento,telefono_establecimiento,categoria,direccion_web\nR -HU-871,A,,LAS ACACIAS,"Barrio del Cinca, 16",GRADO (EL),974304035,1 tenedor,0\nR -HU-1,B,,CERRADO,x,HUESCA,,1 taza,\n', 'resource_id=65': 'signatura,estado,nombre_establecimiento\n'})
        c, = R.cens_cataluna(None); self.assertEqual((c['name'], c['cat'], c['addr'], c['town']), ('Do Laundry Polinya', 'shop:laundry', 'C Romaní, 21', 'Polinyà'))
        s, = R.salut_cataluna(None); self.assertEqual((s['name'], s['cat'], s['phone'], s['town']), ('Farmàcia Marina Isern Cartró', 'amenity:pharmacy', '+34938439301', 'Lliçà de Vall'))
        a, = R.aragon(None); self.assertEqual((a['name'], a['town'], a['phone'], 'at' in a), ('Las Acacias', 'El Grado', '+34974304035', False))

    def test_irlanda_sin_guias_ni_excursiones(self):
        self.con(attractions='Name,Url,Telephone,Latitude,Longitude,Address,County,Photo,Tags\n"Teach an Tae Café",https://www.cafearan.ie/,003539975092,53.06,-9.52,"Inisheer, Aran Islands, ",Galway,,"Food and Drink,Cafe"\n"Walk of Old Galway",,,53.27,-9.05,Galway,Galway,,"Activity Walking Activity Operator Tour"\n')
        p, = R.irlanda(None); self.assertEqual((p['name'], p['cat'], p['web'], p['phone'], p['town']), ('Teach an Tae Café', 'amenity:cafe', 'www.cafearan.ie', '+3539975092', 'Aran Islands'))


if __name__ == '__main__':
    unittest.main()
