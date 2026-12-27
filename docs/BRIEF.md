App-Name: Groundy

Beschreibung: Eine Webapplikation, welche private und professionelle Immobilien Interessenten bei einer Bewertung unterstützt. Die Applikation bündelt verschiedene Makro und Mikro Daten und bereitet diese Daten professionell für die Nutzer auf. Dabei sollen Trends und Indikatoren errechnet werden um den Nutzer bei folgenden Fragestellungen zu unterstützen:

- Ist es ein günstiger Zeitpunkt die Immobilie zu kaufen? Hier sollen vor Allem Finanzkennzahlen einfließen: EZB-Leitzins, Rendite Deutsche Pfandbrief Anleihe, Bauzinsen, Bodenrichtwert, Gründstrückspreise, Inflation, Sprengnatter Marktpreis Immobilie. Wie sieht es allgemein in dem Bundeslang und Land um die Wirtschaft aus? Wirtschaftliche Kennzahlen wie BIP Entwicklung und Arbeitslosenzahlen?
- Wie sieht es um den Ort aus? Ist dieser Ort eher im Auf- oder Abschwung? Einwohnzerzahl Trend, Arbeitslosigkeit, Firmengründungen / Registrierungen, Kriminalitätsstatistik, Alterstruktur des Orts, Nachrichten (positive,negativ), Insolvenzen 
- Wie sieht es mit den Umweltbedingungen aus, vor Allem Sonneneinstrahlung (eher positiv zu bewerten), Niederschlagsmenge und Wind (eher negativ), evtl. Lärmbelästigung?
- Gibt es im Umkreis von 1km Einrichtungen welche sich eher negativ auswirken: Zuggleis, Autobahn, große Straße, Tankstelle, Einkaufzentrum, Flüchtlingsheim, hohes/großes Gebäude

Funktionale Anforderungen:
- Integration verschiedener Webdienste zu erfassung der 
- Public View mit eingeschränkter Funktionsansicht
- Private View mit erweiterter Funktionsansicht und perspektivisch mit einer Paywall um je nach Abomodell unterschiedliche Funktionen zu unterstützen
- Public View zugänglich anonym ohne Nutzer
- Priate View nur für registrierte Nutzer zugänglich
- Registrierung über OAuthProvider: Facebook, Googlemail
- Nutzung Google-Maps Karte aber mit anderem Design, gibt es Alternativen zu Google Maps?
- Gruppoerung von verschiedenen Kennzahlen in Kacheln, welche flexible konfiguriert werden könnnen.
- Laden der verschiedenen Daten asynchron von verfügbaren Webdiensten
- Mögliche Persistierung in einer Datenbank
- Eingabe Bundesland, Ort/PLZ oder genauer die Adresse

Nicht funktionale Anforderungen: 
- Unterstützung Mehrsprachigkeit vorbereiten. Zu aller erst Deutsch aber dann evtl. noch Englisch.
- hohen Sicherheitsanspruch