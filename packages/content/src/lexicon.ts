/**
 * Frequency-ranked English lexicon (~2400 words, descending frequency).
 * Rank position drives Zipf-weighted sampling in the word generator
 * (PRD §10.3): weight ∝ 1/rank. Curated from standard frequency lists;
 * lowercase alphabetic only — punctuation/casing are added by stage 4+.
 */
const WORDS =
  'the of and to in a is that it was for on are as with his they be at one ' +
  'have this from or had by word but not what all were when we there can an ' +
  'your which their said if do will each about how up out them then she many ' +
  'some so these would other into has more her two like him see time could no ' +
  'make than first been its who now people my made over did down only way find ' +
  'use may water long little very after called just where most know get ' +
  'through back much before go good new write our used me man too any day same ' +
  'right look think also around another came come work three must because does ' +
  'part even place well such here take why things help put years different ' +
  'away again off went old number great tell men say small every found still ' +
  'between name should home big give air line set own under read last never us ' +
  'left end along while might next sound below saw something thought both few ' +
  'those always looked show large often together asked house world going want ' +
  'school important until form food keep children feet land side without boy ' +
  'once animals life enough took sometimes four head above kind began almost ' +
  'live page got earth need far hand high year mother light parts country ' +
  'father let night following picture being study second eyes soon times story ' +
  'boys since white days ever paper hard near sentence better best across ' +
  'during today others however sure means knew try told young miles sun ways ' +
  'thing whole hear example heard several change answer room against top ' +
  'turned three learn point city play toward five using himself usually money ' +
  'seen car morning long body upon family later turn move face door cut done ' +
  'group true half red fish plants living black eat short united run book gave ' +
  'order open ground cold really table remember tree course front ' +
  'space inside ago sad early ill learned brought close nothing though idea ' +
  'before lived became add become grow draw yet less wind behind cannot ' +
  'letter among able dog shown mean rest perhaps certain six feel fire ' +
  'ready green yes built special ran full town complete oh person hot anything ' +
  'hold state list stood hundred ten fast felt kept notice strong voice ' +
  'probably area horse matter stand box start that potatoes bring warm common ' +
  'bright leaves surface quickly song check moon outside covered wonder ' +
  'plain figure stars front waves rock done beautiful heat pattern ' +
  'clear held describe product happened whether snow past bank quite ' +
  'reached government tiny possible heart real simple south leave problem ' +
  'piece told usual friends easy heavy taken hours glass known war lay weather ' +
  'root instruments meet third months paragraph raised represent soft whose ' +
  'moment stay column village wild deep wall track shall held circle include ' +
  'built cost maybe business separate break uncle hunting flow lady students ' +
  'human art feeling supply corner electric insects crops tone hit sand ' +
  'doctor provide thus cool cause please operate ocean speed trip nine ' +
  'wheel free plane system behind range steel plan clothes proud value wife ' +
  'sharp company radio glad receive nation blue rather instead question wrote ' +
  'method fig king size vary happy machine gone yellow silent trade rather ' +
  'consonant either total deal determine evening nor rope cotton apple ' +
  'details entire compound smell arms decided position direct produce nature ' +
  'level truck laughed history effect underline view sign else century else ' +
  'gas fact process million bed board pair spread rolled bear wonder smiled ' +
  'angle fraction race window difficult present result jumped visit type ' +
  'president brown edge law seeds increase interest sister train middle mine ' +
  'winter wide written length reason kept summer lake moved son bird brother ' +
  'garden race farm anyone force test store shoulder industry wash blocks ' +
  'spot legs sat main north dance rule science afraid women speak eight ' +
  'produce pull son mean clean visit dark ball material special heavy fine ' +
  'pair circle spent maybe circle skin bought led pitch count ice although ' +
  'stream finally lot indeed act rhythm exercise arms lifted married suddenly ' +
  'chief factories mall mount region grew skin valley type factors ' +
  'gold soldiers guess silent chance located sir gone save met seven build ' +
  'poem trouble border object age minutes teacher string dollars send sight ' +
  'chief drive wing capital speak cover fresh block dictionary spring ' +
  'weight prepared pretty solution fair printed cool shape corn ' +
  'shop suffix especially shoes actually nose afternoon silver dead weight ' +
  'rose alone drawing sit contrast eastern experiment tools engine cattle ' +
  'die hair century melody stone division touch information express section';

/**
 * Everyday vocabulary beyond the frequency list. Ranked after it, so common
 * words still dominate sampling, but rare letters (j q x z) and one-hand
 * alphabets have real words to draw on instead of filler.
 */
const MORE_WORDS =
  'dad ads fad sag dads adds saga flag flags flash gala halls salad falls ' +
  'lash dash slash flask flasks asks lads lass gals hash ash jazz jump jumps ' +
  'joke jokes judge jury juice jacket jewel jelly jet jar join joint journal ' +
  'journey joy jungle junior justice subject project major reject enjoy ' +
  'adjust quick quiet quote queen quarter quiz quit quota quality quantity ' +
  'request require equal square squad liquid unique antique squeeze sequence ' +
  'frequent acquire exact exam taxi extra mixed relax expect expert explain ' +
  'explore export expand extend extreme fix fixed index context complex flex ' +
  'latex oxygen textile maximum luxury zero zone puzzle prize lazy dozen ' +
  'frozen crazy breeze breezy freeze blaze blazing fuzzy fizz buzz dizzy ' +
  'gaze glaze graze hazy maze ozone pizza plaza razor seize sneeze waltz ' +
  'wizard zebra zigzag horizon magazine realize organize recognize ability ' +
  'accept access account achieve active actor actual adapt address admire ' +
  'admit adopt adult advance advantage adventure advice affair afford agency ' +
  'agenda agent agree ahead aid aim aircraft alarm album alert alien align ' +
  'alike allow almond alter amaze amount ample amuse analyze anchor ancient ' +
  'anger annual anxiety apart appeal appear applause apply approach approve ' +
  'april arch argue arise armor arrange arrest arrive arrow article artist ' +
  'aside aspect asset assist assume attach attack attempt attend attic ' +
  'attract auction audio august author autumn avenue average avoid awake ' +
  'award aware awkward bacon badge baggage bake balance balcony balloon ' +
  'bamboo banana banner bargain barely barn barrel barrier basic basket ' +
  'battery battle beach beacon beam bean beard beast beat beef beg behave ' +
  'belief bell belong belt bench bend benefit beside bet beyond bicycle bid ' +
  'bike bind biscuit bite bitter blade blame blank blanket blend bless blind ' +
  'blink bloom blossom blow boil bold bolt bone bonus boost boot borrow ' +
  'boss bottle bottom bounce bowl brain branch brand brass brave bread ' +
  'breakfast breath breathe brick bridge brief brisk broad broken bronze ' +
  'broom brush bubble bucket budget buffalo bug bulb bulk bundle ' +
  'burden burn burst bus bush busy butter button buyer cabin cabinet cable ' +
  'cactus cage cake calendar calm camera camp canal cancel candle candy ' +
  'canoe canvas canyon capable captain capture carbon card career careful ' +
  'cargo carpet carrot carve castle casual catalog catch category cave ' +
  'ceiling celebrate cell cement center ceremony chain chair chalk challenge ' +
  'chamber champion channel chapter charge charity charm chart chase cheap ' +
  'cheek cheer cheese chef cherry chess chest chew chicken chimney chin ' +
  'chocolate choice choir choose chorus church cinema citizen civil claim ' +
  'clap clarify classic claw clay clerk clever click client cliff climate ' +
  'climb clinic clip clock closet cloth cloud clown club clue cluster coach ' +
  'coal coast coat code coffee coil coin collar collect colony combine ' +
  'comedy comfort comic command comment commit compact compare compass ' +
  'compete compose compute concept concert conclude concrete condition ' +
  'conduct confirm conflict confuse connect consider console construct ' +
  'consult consume contact contain contest continue contract control ' +
  'convince cook copper copy coral core correct cottage couch counter couple ' +
  'coupon courage court cousin cozy crack cradle craft crane crash crawl ' +
  'cream create credit creek crew cricket crime crisp critic cross crouch ' +
  'crowd crown crucial cruel cruise crumb crunch crush cry crystal cube ' +
  'culture cup cupboard curious current curtain curve cushion custom cycle ' +
  'daily dairy damage damp danger daring database daughter dawn deadline ' +
  'debate debris debt decade december decent decide deck decline decorate ' +
  'decrease deer defend define degree delay deliver demand denial dentist ' +
  'deny depart depend deposit depth deputy derive desert design desk despite ' +
  'destroy detail detect develop device devote diagram dial diamond diary ' +
  'diesel diet differ digital dignity dilemma dinner dinosaur diploma dirt ' +
  'disagree discover discuss disease dish dismiss display distance divert ' +
  'divide dolphin domain donate donkey donor dose double dove draft dragon ' +
  'drama drastic dream dress drift drill drink drip driver drop drum dry ' +
  'duck dune dust duty dwarf dynamic eager eagle earn easel echo ecology ' +
  'economy edit educate effort egg elbow elder elegant element elephant ' +
  'elevator elite embark embrace emerge emotion employ empower enable ' +
  'endless endorse enemy energy enforce engage enhance enlist enrich enroll ' +
  'ensure envelope episode equip erase erosion error erupt escape essay ' +
  'essence estate eternal ethics evidence evoke evolve excess exchange ' +
  'excite exclude excuse execute exhaust exhibit exile exist exit exotic ' +
  'expire expose eyebrow fabric faculty fade faint faith fame fancy fantasy ' +
  'fashion fatal fatigue fault favorite feather feature february federal fee ' +
  'feed female fence festival fetch fever fiber fiction field file film ' +
  'filter final finance finger finish firm fiscal fit fitness flame flavor ' +
  'flee flight flip float flock floor flour flower fluid flush fly foam ' +
  'focus fog foil fold follow foot forget fork fortune forum forward fossil ' +
  'foster fox fragile frame friday friend fringe frog frost frown fruit fuel ' +
  'fun funny furnace fury future gadget gain galaxy gallery game gap garage ' +
  'garbage garlic garment gather gauge general genius genre gentle genuine ' +
  'gesture ghost giant gift giggle ginger giraffe girl glance glide glimpse ' +
  'globe gloom glory glove glow glue goat goddess golden goose gorilla ' +
  'gospel gossip govern gown grab grace grain grant grape grass gravity grid ' +
  'grief grit grocery grunt guard guide guilt guitar gym habit hammer ' +
  'hamster handle harbor harvest hat hawk hazard health hedgehog height ' +
  'hello helmet herb hero hidden highway hint hip hire hobby hockey holiday ' +
  'hollow honey hood hope horn horror hospital host hotel hover hub huge ' +
  'humble humor hungry hunt hurdle hurry hurt hybrid icon identify idle ' +
  'ignore illegal illness image imitate immense immune impact impose improve ' +
  'impulse inch income indicate indoor infant inform inhale inherit initial ' +
  'inject injury inmate inner innocent input inquiry insane inspire install ' +
  'intact invest invite involve iron island isolate issue item ivory ' +
  'kangaroo keen kettle key kick kid kidney kindness kit kitchen kite kitten ' +
  'kiwi knee knife knock label labor ladder lamp language laptop latin ' +
  'laundry lava lawn lawsuit layer leader leaf lean leather lecture legal ' +
  'legend leisure lemon lend lens leopard lesson liar liberty library ' +
  'license lift limb limit link lion litter lizard load loan lobster local ' +
  'lock logic lonely loop lottery loud lounge love loyal lucky lumber lunar ' +
  'lunch lyrics magic magnet maid mail maintain maple marble march margin ' +
  'marine market marriage mask mass master match meadow measure meat ' +
  'mechanic medal media member memory mention menu mercy merge merit merry ' +
  'mesh message metal midnight milk mimic mind minimum minor miracle mirror ' +
  'misery miss mistake mixture mobile model modify monitor monkey monster ' +
  'moral mosquito motion motor mouse movie muffin mule multiply muscle ' +
  'museum mushroom mutual myself mystery myth naive napkin narrow nasty neck ' +
  'negative neglect neither nephew nerve nest net network neutral news nice ' +
  'noble noise nominee noodle normal notable note novel nuclear nurse nut ' +
  'oak obey oblige obscure observe obtain obvious occur october odor offer ' +
  'office oil okay olive olympic omit onion online onto opera opinion oppose ' +
  'option orange orbit orchard ordinary organ orient original orphan ostrich ' +
  'outdoor outer output oval oven owner oyster pact paddle palace palm panda ' +
  'panel panic panther parade parent park parrot party patch path patient ' +
  'patrol pause pave payment peace peanut pear peasant pelican pen penalty ' +
  'pencil pepper perfect permit pet phone photo phrase physical piano picnic ' +
  'pig pigeon pill pilot pink pioneer pipe planet plastic plate plug ' +
  'plunge poet polar pole police pond pony pool popular portion post potato ' +
  'pottery poverty powder power practice praise predict prefer prevent price ' +
  'pride primary print priority prison private profit program promote proof ' +
  'property prosper protect public pudding pulp pulse pumpkin punch pupil ' +
  'puppy purchase purity purpose purse push rabbit raccoon rack radar rail ' +
  'rain raise rally ramp ranch random rapid rare rate raven raw rebel ' +
  'rebuild recall recipe record recycle reduce reflect reform refuse regret ' +
  'regular release relief rely remain remind remove render renew rent reopen ' +
  'repair repeat replace report rescue resemble resist resource response ' +
  'retire retreat return reunion reveal review reward rib ribbon rice rich ' +
  'ride ridge rigid ring riot ripple risk ritual rival road roast ' +
  'robot robust rocket romance roof rookie rotate rough round route royal ' +
  'rubber rude rug rural saddle sadness safe sail salmon salon salt salute ' +
  'sample satisfy sauce sausage scale scan scare scatter scene scheme ' +
  'scissors scorpion scout scrap screen script scrub search season seat ' +
  'secret security seek segment select sell seminar senior sense series ' +
  'service session settle setup shadow shaft shallow share shed shell ' +
  'sheriff shield shift shine ship shiver shock shoot shove shrimp shrug ' +
  'shuffle shy sibling sick siege signal silk silly similar siren situate ' +
  'skate sketch ski skill skirt skull slab slam sleep slender slice slide ' +
  'slight slim slogan slot slow slush smart smile smoke smooth snack snake ' +
  'snap sniff soap soccer social sock soda sofa solar soldier solid solve ' +
  'someone sorry sort soul soup source spare spatial spawn speaker sphere ' +
  'spice spider spike spin spirit split spoil sponsor spoon sport spray ' +
  'squirrel stable stadium staff stage stairs stamp station steak stem step ' +
  'stereo stick sting stock stomach stool stove strategy street strike ' +
  'struggle stuff stumble style submit subway success sudden suffer sugar ' +
  'suggest suit sunny sunset super supreme surge surprise surround survey ' +
  'suspect sustain swallow swamp swap swarm swear sweet swift swim swing ' +
  'switch sword symbol symptom syrup tackle tag tail talent talk tank tape ' +
  'target task taste tattoo tax team tenant tennis tent term text thank ' +
  'theme theory thumb thunder ticket tide tiger tilt timber tired tissue ' +
  'title toast tobacco toddler toe toilet token tomato tomorrow tongue ' +
  'tonight tool tooth topic topple torch tornado tortoise toss tourist tower ' +
  'traffic tragic transfer trap trash travel tray treat trend trial tribe ' +
  'trick trigger trim trophy trumpet trust truth tube tuition tumble tuna ' +
  'tunnel turkey turtle twelve twenty twice twin twist typical typing ugly ' +
  'umbrella unable unaware undo unfair unfold unhappy uniform universe ' +
  'unknown unlock unusual unveil update upgrade uphold upper upset urban ' +
  'urge usage useful useless utility vacant vacuum vague valid valve van ' +
  'vanish vapor vast vault vehicle velvet vendor venture venue verb verify ' +
  'version vessel veteran viable vibrant vicious victory video vintage ' +
  'violin virtual virus visa vital vivid vocal void volcano volume vote ' +
  'voyage wage wagon wait walnut warfare warrior wasp waste wave wealth ' +
  'wear weasel web wedding weekend weird welcome west wet whale wheat ' +
  'whip whisper widen width win wine wink wire wisdom wise wish witness wolf ' +
  'woman wood wool worker worry worth wrap wreck wrestle wrist wrong yard ' +
  'yawn yearly yoga youth zoo';

let cached: string[] | null = null;

/** Words in frequency order, de-duplicated (first occurrence keeps its rank). */
export function lexicon(): readonly string[] {
  if (!cached) {
    const seen = new Set<string>();
    cached = `${WORDS} ${MORE_WORDS}`.split(/\s+/).filter((w) => {
      if (w.length === 0 || seen.has(w)) return false;
      seen.add(w);
      return true;
    });
  }
  return cached;
}

/** Zipf weight for a word at frequency rank r (0-based): 1/(r+1). */
export function zipfWeight(rank: number): number {
  return 1 / (rank + 1);
}
