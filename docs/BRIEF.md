App name: Groundy

Description: A web application that supports private and professional property buyers in assessing a property. The application brings together various macro and micro data and prepares them professionally for its users. It should calculate trends and indicators that help the user with the following questions:

- Is it a good time to buy the property? This should draw mainly on financial indicators: ECB key interest rate, yield of German Pfandbriefe, mortgage rates, Bodenrichtwert (official standard land value), land prices, inflation, Sprengnetter market price for property. How is the economy doing in general in the federal state and in the country? Economic indicators such as GDP growth and unemployment figures?
- What about the town itself? Is it on the way up or down? Population trend, unemployment, company foundations / registrations, crime statistics, age structure of the town, news (positive, negative), insolvencies
- What are the environmental conditions, above all solar radiation (rather positive), precipitation and wind (rather negative), possibly noise?
- Are there facilities within 1 km that tend to have a negative effect: railway track, motorway, major road, petrol station, shopping centre, refugee accommodation, tall/large building

Functional requirements:
- Integration of various web services to collect the data
- Public view with a limited set of functions
- Private view with an extended set of functions and, in the longer term, a paywall to support different functions depending on the subscription model
- Public view accessible anonymously, without a user account
- Private view accessible to registered users only
- Registration through OAuth providers: Facebook, Googlemail
- Use of a Google Maps map but with a different design; are there alternatives to Google Maps?
- Grouping of various indicators in tiles that can be configured flexibly
- Asynchronous loading of the various data from available web services
- Possible persistence in a database
- Input of federal state, town/postcode or, more precisely, the address

Non-functional requirements:
- Prepare support for several languages. German first, but possibly English later.
- High security standards
