/** verb|name|other ways to say it. See ../activities.ts. */
const LINES = `
ran|a marathon|ran a marathon
ran|a half marathon|ran a half marathon
ran|a 5k|ran a 5k
ran|a 10k|ran a 10k
did|a triathlon|ironman
went|running|jogging, a run
went|cycling|bike ride, biking, bike riding
played|pickleball|
played|tennis|
played|golf|golfing
played|pickup basketball|pick up basketball
played|pickup soccer|pick up soccer
went|bowling|
went|roller skating|rollerskating, roller rink
went|skateboarding|
went|go-karting|go karts, gokarting
went|axe throwing|
went to|a shooting range|gun range
did|archery|
did|yoga|yoga class
did|hot yoga|bikram yoga
did|pilates|pilates class
took|a boxing class|boxing, boxing lesson, boxing gym
did|brazilian jiu-jitsu|bjj, jiu jitsu, jiujitsu
ran|an ultramarathon|ultra marathon, 50k, 100 miler, 50 miler, ran an ultra
ran|a 15k|
ran|a turkey trot|thanksgiving run
ran|a color run|colour run, did a color run
ran|a relay race|ragnar
ran|a trail race|
ran|a mile under six minutes|sub 6 mile, six minute mile
ran|a beer mile|
ran|a mud run|tough mudder, spartan race, obstacle course race, obstacle race, warrior dash
ran|a stair climb|tower climb, climbed stairs of a skyscraper
did|a duathlon|
did|a Hyrox race|hyrox
did|a swim meet|
did|a century ride|100 mile bike ride, biked 100 miles, gran fondo
did|a bike race|criterium, crit race
did|a bike tour|bike tour of a city
did|a powerlifting meet|powerlifting competition
did|a bodybuilding show|bodybuilding competition
did|a CrossFit competition|
did|a CrossFit class|crossfit, crossfit workout
did|a spin class|soulcycle, spinning class
did|goat yoga|goat yoga class
did|puppy yoga|puppy yoga class
did|aerial yoga|aerial yoga class
did|sunrise yoga|yoga on the beach, beach yoga, rooftop yoga
did|paddleboard yoga|sup yoga, paddle board yoga
did|a barre class|barre
did|a Zumba class|zumba
did|a kickboxing class|kickboxing
did|a Muay Thai class|muay thai
did|a judo class|judo
did|a karate class|karate
did|a taekwondo class|taekwondo, tae kwon do
did|a krav maga class|krav maga, self defense class, self defence class
did|a capoeira class|capoeira
did|a kendo class|kendo
did|a tai chi class|tai chi
did|an aikido class|aikido
did|a trampoline park|trampolining, trampoline, sky zone
did|a ninja warrior course|ninja warrior, ninja warrior gym
did|a ropes course|high ropes course, treetop adventure, aerial park, high ropes
did|parkour|parkour class, freerunning
did|gymnastics|gymnastics class, adult gymnastics
did|a 24-hour race|
did|a hot dog eating contest|eating contest, hot dog contest, food eating contest
did|a murph|murph workout
did|a fun run|charity run, charity 5k, charity walk, walk for charity
did|roller derby|roller derby bout
did|track cycling|velodrome
did|a drag race|drag racing, drag strip
did|a track day|drove a race car, drove on a race track, race car driving
did|horse jumping|show jumping, horse show
did|a rowing class|rowing, sculling
did|a synchronized swimming class|synchronized swimming, artistic swimming
went|fencing|fencing class, fencing lesson
went|curling|curling lesson, learn to curl
went|bobsledding|bobsled, bobsleigh, luge
went|indoor skiing|indoor ski slope
went|figure skating|figure skating lesson
went|rollerblading|roller blading, inline skating, rollerblade
went|longboarding|longboard
went|BMX riding|bmx, bmx racing
went|dirt biking|dirt bike, motocross, rode a dirt bike
went|motorcycle riding|rode a motorcycle, motorcycle ride, motorcycle trip, motorcycle
went|segwaying|segway, segway tour, rode a segway
went|electric scootering|rented a scooter, electric scooter
went|hoverboarding|hoverboard, onewheel, one wheel
went|zorbing|zorb, zorb ball, bubble soccer, bubble football
went|swimming laps|lap swimming
went|platform diving|high dive, jumped off the high dive, springboard diving, diving board
went|e-biking|ebike, e bike ride, electric bike
went|unicycling|unicycle, learned to unicycle
went|tandem cycling|tandem bike, rode a tandem bike
went|knife throwing|threw knives
went|batting|batting cages
went|top golfing|topgolf, top golf, driving range
went|lawn bowling|bocce, bocce ball, petanque, played bocce
went|duckpin bowling|
went|disc golfing|disc golf, frisbee golf, frolf, played disc golf
played|ultimate frisbee|ultimate, ultimate frisbee game
played|frisbee|threw a frisbee
played|beach volleyball|beach volleyball game, sand volleyball
played|volleyball|indoor volleyball, vball
played|badminton|
played|table tennis|ping pong, pingpong, table tennis tournament
played|squash|
played|racquetball|racketball
played|padel|padel tennis, paddle tennis
played|beach tennis|
played|spikeball|roundnet
played|dodgeball|dodge ball
played|kickball|kickball league
played|softball|softball game, softball league
played|baseball|pickup baseball
played|wiffle ball|wiffleball
played|flag football|flag football game, touch football
played|rugby|rugby match, touch rugby
played|lacrosse|
played|field hockey|
played|ice hockey|pickup hockey, beer league hockey
played|street hockey|roller hockey, ball hockey
played|floorball|
played|water polo|
played|underwater hockey|
played|handball|
played|netball|
played|cricket|gully cricket
played|futsal|indoor soccer
played|five-a-side soccer|five a side, 5 a side
played|sepak takraw|
played|gaelic football|hurling
played|polo|horse polo
played|croquet|
played|cornhole|corn hole
played|horseshoes|horseshoe pitching
played|shuffleboard|
played|18 holes of golf|18 holes, round of golf, full round of golf
played|tug of war|
played|quidditch|quadball
|played in a recreational league|rec league, joined a rec league, intramurals
|played in a tournament|sports tournament
played|a pickup game with strangers|pickup game
went to|a baseball game|mlb game
went to|a basketball game|nba game
went to|a football game|nfl game
went to|a hockey game|nhl game
went to|a soccer game|soccer match, football match, mls game
went to|a college football game|
went to|a high school football game|friday night lights
went to|a minor league baseball game|minor league game, minor league baseball
went to|a cricket match|test match
went to|a tennis tournament|
went to|a golf tournament|
went to|a horse race|horse racing, races at the track
went to|a car race|nascar race, formula 1 race, f1 race, grand prix, indycar race
went to|a monster truck rally|monster trucks, monster truck show, monster jam
went to|a demolition derby|
went to|a rodeo|
went to|a boxing match|
went to|an MMA fight|ufc fight, cage fight, ufc
went to|a wrestling show|wwe, wrestling match, pro wrestling
went to|a lucha libre match|lucha libre
went to|a sumo tournament|sumo, sumo wrestling, sumo match
went to|a bullfight|
went to|a jai alai match|jai alai
went to|a tailgate|tailgating, tailgated
went to|a watch party|super bowl party
went to|a bouldering competition|climbing competition
went to|a running club|run club
went to|a skate park|skatepark
went to|a surf competition|
went to|a track meet|
got|a black belt|earned my black belt
got|a hole in one|
got|a strike in bowling|bowled a strike, bowled a turkey
got|a personal record|pr, personal best, new pr
got|a muscle-up|first muscle up
got|a pull-up|first pull up, did a pull up, did my first pull up
|threw a first pitch|ceremonial first pitch, first pitch
|deadlifted twice my body weight|2x bodyweight deadlift
|benched two plates|benched 225, bench pressed 225
|squatted three plates|squatted 315
|did a backflip|backflip, back flip, learned to backflip
|did a handstand|handstand, held a handstand
|did the splits|
|did a cartwheel|cartwheel
|did 100 push-ups|100 push ups, 100 pushups
|learned to swim|swimming lesson, swim lessons, learned how to swim
|learned to ride a bike|learned how to ride a bike, rode a bike for the first time
|learned to skate|learned to ice skate, learned how to skate
|learned to skateboard|learned how to skateboard, landed an ollie, did an ollie, landed a kickflip
|caught a foul ball|foul ball
|caught a home run ball|home run ball
|hit a home run|home run
|hit a half-court shot|half court shot
|dunked a basketball|dunked
|scored a goal|scored my first goal
|won a race|came first in a race
|won a trophy|won a medal, won a tournament
|qualified for the Boston Marathon|bq, qualified for boston
|met a pro athlete|met an athlete, met a football player, met a basketball player
|stormed the field|rushed the field, stormed the court, rushed the court
|swam a mile|mile swim
|biked across a country|cycled across a country
|biked across a famous bridge|biked across the golden gate bridge
|walked 100 miles|100 mile walk
|coached a youth team|coached a team, coached little league, coached kids
`;

export default LINES;
