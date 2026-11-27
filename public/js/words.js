// Sdílený seznam českých slov (prohlížeč i server)
(function (root) {
  const raw = `dům pes kočka auto strom voda okno stůl židle kniha škola město vesnice řeka hora les pole louka slunce měsíc
hvězda nebe mrak déšť sníh vítr bouřka duha jaro léto podzim zima ráno večer noc den týden rok čas hodina minuta chvíle
práce hra míč kolo vlak letadlo loď loďka cesta silnice most hrad zámek kostel obchod trh chléb rohlík máslo sýr mléko
vejce maso ryba polévka knedlík zelí brambora jablko hruška švestka třešně jahoda malina borůvka citron pomeranč banán
mrkev cibule česnek okurka rajče paprika houba ořech med cukr sůl čaj káva šťáva přítel kamarád rodina máma táta bratr
sestra babička dědeček strýc teta dítě chlapec dívka muž žena člověk lidé učitel lékař hasič policie kuchař řidič pilot
malíř zpěvák hráč zelený modrý červený žlutý černý bílý šedý hnědý růžový fialový oranžový velký malý dlouhý krátký
vysoký nízký rychlý pomalý nový starý mladý krásný hezký ošklivý dobrý špatný teplý studený horký chladný suchý mokrý
těžký lehký silný slabý veselý smutný chytrý šťastný líný pilný tichý hlasitý běžet skákat plavat létat chodit číst psát
počítat kreslit malovat zpívat tančit hrát spát jíst pít vařit péct mýt uklízet stavět opravit kupovat prodávat otevřít
zavřít mluvit říkat ptát odpovědět myslet vědět znát učit pomáhat hledat najít ztratit vyhrát prohrát dívat poslouchat
slyšet vidět cítit smát plakat čekat začít skončit klávesnice počítač telefon obrazovka myš tužka pero sešit papír taška
batoh hodinky brýle klobouk čepice bunda kabát tričko kalhoty boty ponožky rukavice šála deštník klíč dveře zahrada balkon
kuchyně ložnice koupelna pokoj schody střecha zeď podlaha lampa postel skříň police koberec zrcadlo zvíře kůň kráva
prase ovce koza slepice kohout kachna husa zajíc králík liška vlk medvěd jelen srna ježek veverka myška krtek žába had
ještěrka motýl včela mravenec pavouk moucha komár sova orel vrána vrabec holub čáp labuť delfín velryba žralok želva
krokodýl slon žirafa lev tygr opice zebra velbloud tučňák chobotnice svět země moře oceán ostrov poušť jeskyně sopka
údolí potok rybník jezero kámen písek tráva květina růže tulipán list větev kořen semínko ovoce zelenina radost láska
přátelství štěstí odvaha síla rychlost vítězství souboj poklad kouzlo drak rytíř princezna král královna meč štít šíp luk
koruna příběh pohádka dobrodružství záhada ďábel laťka ťuknout báseň píseň dlaň kaštan gól móda tón kóta přistání
raketa planeta vesmír kometa meteor laser robot energie výbuch exploze pevnost věž brána zbroj helma bitva vítěz
`;
  // bez háčků a čárek – jen obyčejná písmena a–z
  const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = Array.from(new Set(raw.split(/\s+/).map(strip).filter(w => /^[a-z]{2,}$/.test(w))));
  const short = list.filter(w => w.length <= 4);
  const medium = list.filter(w => w.length >= 5 && w.length <= 7);
  const long = list.filter(w => w.length >= 8);
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const sentences = [
    'Pes stekal na kocku u plotu.', 'Dnes je krasny slunecny den.', 'Babicka peče jablecny kolac.', 'Na louce kvetou zlute pampelisky.',
    'Rano jsem jel vlakem do mesta.', 'Moje sestra rada cte knihy.', 'Ve skole jsme psali diktat.', 'Drak letel vysoko nad hradem.',
    'Kamarad mi pujcil novy mic.', 'V lese jsme nasli velkou houbu.', 'Rytir zachranil princeznu.', 'Tata vari vybornou polevku.',
    'Zima prisla a napadl snih.', 'Robot umi rychle psat na klavesnici.', 'Vcela sbira med na zahrade.', 'Raketa odletela ke hvezdam.',
    'Kocka spi na teple posteli.', 'Hrali jsme fotbal az do vecera.', 'Na rybniku plavou kachny.', 'Ucitel nam ukazal mapu sveta.',
    'Lev je kral zvirat.', 'Kazdy den trenuji psani.', 'Mlado jablko je kysele.', 'Delfin skace z vody.',
  ].map(strip);
  const W = { list, short, medium, long, letters, sentences, strip };
  W.random = arr => (arr || list)[Math.floor(Math.random() * (arr || list).length)];
  if (typeof module !== 'undefined' && module.exports) module.exports = W;
  else root.CZ_WORDS = W;
})(this);
