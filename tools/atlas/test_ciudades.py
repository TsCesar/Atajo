"""Pruebas de ciudades.py con filas como las que da cada servicio: python3 -m unittest tools/atlas/test_ciudades.py"""
import io, json, os, sys, unittest, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import registros as R
import ciudades as C


class Prueba(unittest.TestCase):
    def con(self, **r):
        """Contesta a cada dirección con lo que toque según un trozo suyo."""
        def baja(u, headers=None, n=5, t=300):
            for k, v in r.items():
                if k.replace('__', '/').replace('_', '-') in u or k in u:
                    return v if isinstance(v, bytes) else v.encode() if isinstance(v, str) else json.dumps(v).encode()
            raise AssertionError('no se esperaba ' + u)
        antes, R.baja = R.baja, baja
        self.addCleanup(lambda: setattr(R, 'baja', antes))

    def test_recarga_francia(self):
        cab = 'nom_operateur,nom_enseigne,id_station_itinerance,id_station_local,nom_station,adresse_station,nbre_pdc,id_pdc_itinerance,id_pdc_local,puissance_nominale,prise_type_ef,prise_type_2,prise_type_combo_ccs,prise_type_chademo,gratuit,condition_acces,horaires,accessibilite_pmr,station_deux_roues,date_maj,consolidated_longitude,consolidated_latitude,consolidated_code_postal,consolidated_commune,consolidated_is_lon_lat_correct'
        fila = lambda **k: ','.join({**dict(nom_operateur='IONITY', nom_enseigne='IONITY', id_station_itinerance='FRIONP1', nbre_pdc='4', id_pdc_itinerance='E1', puissance_nominale='350', prise_type_2='false', prise_type_combo_ccs='true', gratuit='false', condition_acces='Accès libre', horaires='24/7', date_maj='2026-11-02', consolidated_longitude='1.85', consolidated_latitude='48.1',
                                              consolidated_code_postal='28000', consolidated_commune='Chartres', adresse_station='Aire de Chartres 28000 CHARTRES'), **k}.get(c, '') for c in cab.split(','))
        l = [fila(), fila(id_pdc_itinerance='E2', consolidated_longitude='1.8501'), fila(id_pdc_itinerance='E3', puissance_nominale='22000', prise_type_2='True', prise_type_combo_ccs='False'), fila(id_pdc_itinerance='E3'),
             fila(id_station_itinerance='FRX2', id_pdc_itinerance='F1', condition_acces='Accès réservé'), fila(id_station_itinerance='FRX3', id_pdc_itinerance='G1', station_deux_roues='true'), fila(id_station_itinerance='FRX4', id_pdc_itinerance='H1', nom_enseigne='LIDL', date_maj='2021-01-01', consolidated_longitude='3.1')]
        self.con(datasets={'resources': [{'format': 'csv', 'url': 'https://x/consolidation-irve.csv'}]}, consolidation='\n'.join([cab, *l]))
        a, b = C.recarga_francia(None)
        self.assertEqual((a['name'], a['town'], a['pc'], a['addr'], a['hours'], a['date']), ('Ionity', 'Chartres', '28000', 'Aire de Chartres', '24/7', 202611))
        # Dos postes a unos metros son la misma estación; el repetido no cuenta y los vatios pasan a kilovatios
        self.assertEqual(a['tags'], {'socket:type2_combo': '2', 'socket:type2_combo:output': '350 kW', 'socket:type2': '1', 'socket:type2:output': '22 kW', 'capacity': '4', 'operator': 'Ionity', 'fee': 'yes'})
        self.assertNotIn('src', a); self.assertEqual((b['name'], b['src']), ('Lidl', R.OTRAS))

    def test_recarga_alemania(self):
        cab = 'Ladeeinrichtungs-ID;Betreiber;Anzeigename (Karte);Status;Anzahl Ladepunkte;Straße;Hausnummer;Postleitzahl;Ort;Breitengrad;Längengrad;Öffnungszeiten;Steckertypen1;Nennleistung Stecker1;Steckertypen2;Nennleistung Stecker2'
        l = ['Ladesäulenregister;;', 'Betreiber, die das Anzeigeverfahren…;;', cab, '1;EnBW AG;EnBW;In Betrieb;2;Hauptstr.;5;80331;München;48,1371;11,5754;247;DC Fahrzeugkupplung Typ Combo 2 (CCS);300;AC Typ 2 Steckdose;22', '2;EnBW AG;EnBW;In Betrieb;2;Hauptstr.;5;80331;München;48,1373;11,5757;247;AC Typ 2 Steckdose;22;;', '3;X GmbH;;Außer Betrieb;1;A;1;1;B;48,1;11,5;;AC Typ 2 Steckdose;11;;']
        self.con(E_Mobilitaet='<a href="https://data.x/Ladesaeulenregister_BNetzA_2026.csv">', Ladesaeulenregister='\n'.join(l))
        a, = C.recarga_alemania(None)
        self.assertEqual((a['name'], a['addr'], a['town'], a['hours'], a['at']), ('EnBW', 'Hauptstr. 5', 'München', '24/7', [11.5754, 48.1371]))
        self.assertEqual((a['tags']['capacity'], a['tags']['socket:type2'], a['tags']['socket:type2_combo:output']), ('4', '2', '300 kW'))

    def test_italia(self):
        t = 'Estrazione del 2026-12-28\nidImpianto|Gestore|Bandiera|Tipo Impianto|Nome Impianto|Indirizzo|Comune|Provincia|Latitudine|Longitudine\n1|ROSSI SRL|Agip Eni|Stradale|X|VIA ROMA 3 40100|BOLOGNA|BO|44.49|11.34\n2|BIANCHI MARIO S.N.C. DI M. BIANCHI|Pompe Bianche|Stradale|Y|SS 9 KM 1|IMOLA|BO|44.35|11.71\n3|NADIE|Esso|Stradale|Z|A|B|BO|0|0\n'
        self.con(anagrafica=t); a, b = C.gasolineras_italia(None)
        self.assertEqual((a['name'], a['brand'], a['addr'], a['pc'], a['town']), ('Eni', 'Eni', 'Via Roma 3', '40100', 'Bologna')); self.assertEqual(b['name'], 'Bianchi Mario'); self.assertNotIn('brand', b)

    def test_milan(self):
        f = lambda **p: {'type': 'Feature', 'properties': p, 'geometry': {'type': 'Point', 'coordinates': [9.19, 45.46]}}; r = lambda i: {'result': {'resources': [{'format': 'GeoJSON', 'url': f'https://x/{i}.geojson'}]}}
        self.con(**{'id=ds58': r('locales'), 'id=ds3043': r('botteghe'), 'locales': {'features': [f(Codice='PE/1', insegna='bar caffè'), f(Codice='PE/2', insegna='da nino', denominazione_pe='a - Ristorante', DescrizioneVia='VIA ROMA (DEL)', Civico='3'), f(Codice='PE/3', insegna=None)]},
                    'botteghe': {'features': [f(**{'N.': 1, 'TARGA': 'Raimondi', 'GENERE MERCEOLOGICO': 'Cartoleria', 'ANNO': 1776, 'STATUS': 'attiva'}), f(**{'N.': 2, 'TARGA': 'Beretta', 'GENERE MERCEOLOGICO': 'Casalinghi', 'STATUS': 'non attiva'})]}})
        self.assertEqual([(p['name'], p['cat']) for p in C.milan(None)], [('Da Nino', 'amenity:restaurant'), ('Raimondi', 'shop:stationery')])

    def test_japon(self):
        cab = '全国地方公共団体コード,施設名称,施設名称_カナ,営業の種類,業態,所在地_連結表記,緯度,経度,施設電話番号,許可満了日,廃業年月日'
        l = ['1,ラーメン太郎,ラーメンタロウ,飲食店営業,,大分県大分市１－２,３３．２３,131.6,097-555-1234,2031-04-30,', '1,喫茶さくら,,飲食店営業,,,33.24,131.61,,令和12年3月31日,', '1,キッチンカー号,,飲食店営業（自動車）,,,33.24,131.62,,2031-04-30,', '1,閉店屋,,飲食店営業,,,33.25,131.6,,2031-04-30,2026-01-01', '1,旧食堂,,飲食店営業,,,33.26,131.6,,H28.3.31,', '1,ラーメン太郎,,飲食店営業,,,33.23,131.6,,2031-04-30,']
        p = lambda i, t, f, lic='cc-by-40-intl': {'id': i, 'title': t, 'license_id': lic, 'metadata_modified': f, 'organization': {'title': '大分市'}, 'resources': [{'format': 'CSV', 'url': f'https://x/{i}.csv'}]}
        self.con(package={'result': {'results': [p('viejo', '食品等営業許可一覧（令和6年度）', '2025'), p('nuevo', '食品等営業許可一覧（令和7年度）', '2026'), p('otra', '人口', '2026'), p('nc', '食品営業許可施設', '2026', 'cc-nc')]}}, nuevo='\n'.join([cab, *l]))
        a, b = C.japon(None)
        self.assertEqual((a['name'], a['cat'], a['at'], a['phone'], a['addr']), ('ラーメン太郎', 'amenity:restaurant', [131.6, 33.23], '+81975551234', '大分県大分市1-2')); self.assertEqual((b['name'], b['cat']), ('喫茶さくら', 'amenity:cafe'))
        self.assertEqual([C.anio_jp(x) for x in ('2027-04-30', '2026/4/30', '令和10年10月31日', 'H28.3.31', '')], [202704, 202604, 202810, 201603, 0])

    def test_africa(self):
        b = io.BytesIO(); t = ['Country', 'Admin1', 'Facility_n', 'Facility_t', 'Ownership', 'Lat', 'Long', 'LL_source', 'Angola', 'Huila', 'Hospital da Sede', 'Centro de Sa├║de', 'Hospital Provincial', 'Kenya', 'Bouti Dispensary']
        c = lambda l: '<row>' + ''.join(f'<c r="{k}1" t="s"><v>{t.index(v)}</v></c>' if isinstance(v, str) else f'<c r="{k}1"><v>{v}</v></c>' for k, v in l) + '</row>'; N = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        with zipfile.ZipFile(b, 'w') as z:
            z.writestr('xl/sharedStrings.xml', f'<sst {N}>' + ''.join(f'<si><t>{x}</t></si>' for x in t) + '</sst>')
            z.writestr('xl/worksheets/sheet1.xml', f'<worksheet {N}><sheetData>' + c(list(zip('ABCDEFGH', t[:8]))) + c([('A', 'Angola'), ('C', 'Hospital da Sede'), ('D', 'Hospital Provincial'), ('F', -13.5), ('G', 15.1)]) + c([('A', 'Angola'), ('C', 'Hospital da Sede'), ('D', 'Centro de Sa├║de'), ('F', -13.6), ('G', 15.2)]) + c([('A', 'Kenya'), ('C', 'Bouti Dispensary'), ('F', -0.6), ('G', 34.7)]) + '</sheetData></worksheet>')
        self.con(package={'result': {'resources': [{'url': 'https://x/salud.xlsx'}]}}, salud=b.getvalue())
        self.assertEqual([(p['name'], p['cat'], p['at']) for p in C.salud_africa('AO')(None)], [('Hospital da Sede', 'amenity:hospital', [15.1, -13.5]), ('Hospital da Sede', 'amenity:clinic', [15.2, -13.6])])
        self.assertEqual(C.letras('Centro de Sa├║de'), 'Centro de Saúde'); self.assertEqual(C.salud_africa('KE').__name__, 'salud_africa')

    def test_repetidos(self):
        self.assertEqual([p['id'] for p in C.sin_repetir(lambda out: [{'id': 'a'}, {'id': 'b'}, {'id': 'a'}])(None)], ['a', 'b', 'a-2'])


if __name__ == '__main__':
    unittest.main()
