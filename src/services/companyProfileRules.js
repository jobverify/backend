// Classify employer identity and company-authored website summaries only.
// Job titles, role requirements, ATS vendor names and generic "technologies" /
// "solutions" labels are deliberately not evidence of a business model.

export const COMPANY_PROFILE_RULES_VERSION = '2026-12-20.2';

export const normalizeCompanyProfileName = value => String(value || '')
  .normalize('NFKC').toLocaleLowerCase('en')
  .replace(/^\s*\d{3,}\s+/, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  .replace(/(?:\s+(?:private|pvt|limited|ltd|incorporated|inc|llc|llp|plc|corporation|corp))+$/g, '')
  .trim();

const rule = (id, businessModel, industry, pattern) => ({ id, businessModel, industry, pattern });
const WEBSITE_RULES = [
  rule('contract-manufacturing', 'services', 'industrial', /\b(?:contract manufactur(?:er|ing)|electronics manufacturing services|oem\s*\/\s*odm partner)\b/i),
  rule('technical-services', 'services', 'it-services', /\b(?:software testing (?:services|company)|quality assurance services|test automation services|(?:platform|cloud|data|ai) engineering services|security testing services|penetration testing services|cybersecurity services|software engineering teams|dedicated (?:software )?(?:developers|engineers)|embedded engineering teams)\b/i),
  rule('recruitment-software', 'product', 'software', /\b(?:recruit(?:ment|ing)|staffing|talent acquisition|applicant tracking)\s+(?:software|platform|system)\b/i),
  rule('technology-delivery', 'services', 'it-services', /\b(?:it\s*(?:\/\s*ites)?\s+services|(?:custom|offshore|outsourced|software|application|app|web|mobile)\s+(?:software\s+)?development\s+(?:company|services?|partner|agency|firm)|(?:custom software|mobile app|enterprise application) development|(?:software|digital)\s+(?:product\s+)?engineering\s+(?:company|services?|partner)|product engineering (?:company|services?|partner)|technology services|managed (?:it|cloud|security|technology|infrastructure) services|systems? integrator|(?:software|business process|it) outsourcing|software development outsourcing|digital transformation (?:company|partner|services)|salesforce (?:summit |implementation |consulting )?partner)\b/i),
  rule('staffing-agency', 'staffing', 'recruitment', /\b(?:staffing (?:agency|company|services|solutions|firm)|recruitment (?:agency|company|services|solutions|firm)|recruiting (?:agency|company|services|firm)|workforce solutions|talent (?:acquisition|staffing|recruitment) (?:services|solutions|partner)|recruitment and (?:staffing|hr))\b/i),
  rule('advisory-firm', 'consulting', 'professional-services', /\b(?:(?:management|strategy|business|financial|technology|digital|ai(?:\s*[&/]\s*ml)?|sap|it|engineering|global)\s+consult(?:ing|ancy)|consultancy|consulting (?:firm|company|services|partner)|advisory (?:firm|services)|advisory and implementation services)\b/i),
  rule('engineering-delivery', 'services', 'engineering', /\b(?:engineering (?:services|consultancy)|(?:vehicle|automotive|aerospace) testing services|b2b r\s*&\s*d|infrastructure (?:consultancy|engineering)|design and engineering|civil engineering services|construction (?:company|services)|architectural (?:services|design))\b/i),
  rule('financial-software', 'product', 'financial-technology', /\b(?:(?:banking|insurance|lending|investment management|financial|payments?) (?:software|platforms?)|no[ -]code insurance platforms?)\b/i),
  rule('software-platform', 'product', 'software', /\b(?:saas|software[ -]as[ -]a[ -]service|(?:cloud[ -]based|enterprise|business|analytics|security|management|crm|erp|automation|ai[ -]powered|ai[ -]based)\s+(?:[\w-]+\s+){0,3}software|software\s+(?:products?|platform)|(?:cloud|data|ai|ai[ -]powered|agentic|intelligence|analytics|automation|cybersecurity|networking|engagement|workplace|asset management)\s+(?:[\w-]+\s+){0,3}platform|(?:our|the)\s+(?:[\w-]+\s+){0,2}(?:software|operating system)|operating system|cloud computing company)\b/i),
  rule('online-platform', 'product', 'retail', /\b(?:online marketplace|e[ -]?commerce platform|commerce platform|professional networking platform|travel (?:booking|technology) platform|digital payments platform|global payments.{0,35}platform)\b/i),
  rule('diversified-group', 'diversified', 'diversified', /\b(?:conglomerate|diversified (?:business group|industrial group|businesses)|businesses across (?:multiple|diverse) (?:industries|sectors))\b/i),
  rule('semiconductor-products', 'product', 'semiconductors', /\b(?:semiconductor company|semiconductor manufacturer|(?:design|manufacture|manufactures|manufacturing|our)(?:\s+(?:and|of|advanced|innovative|semiconductor|silicon|we|manufacture)){0,4}\s+(?:chips|semiconductors|microcontrollers|fpgas|chipsets|integrated circuits)|electronic design automation software)\b/i),
  rule('pharmaceutical-products', 'product', 'healthcare', /\b(?:(?:pharmaceutical|biopharmaceutical|biopharma|medical device) (?:company|manufacturer)|(?:develops?|manufactures?|delivers?|innovative|our) (?:innovative |high[ -]quality )?(?:medicines|vaccines|medical devices)|point[ -]of[ -]care diagnostic(?:s| platforms?)|(?:surgical|chronic care|post[ -]surgical) products|(?:builds|manufactures|our) (?:advanced )?(?:icu )?(?:ventilators|patient monitors))\b/i),
  rule('defence-products', 'product', 'industrial', /\b(?:products.{0,60}mil standards|(?:our|manufactures?|develops?) (?:defence|defense|aerospace) (?:electronics|equipment|products))\b/i),
  rule('manufactured-products', 'product', 'industrial', /\b(?:manufacturer of|manufacturing company|(?:design(?:s)? and |develops? and )?manufactures? (?:of |and )?(?:industrial|agricultural|scientific|laboratory|medical|electronic|electrical|automotive|equipment|products|components|chemicals)|(?:our|makes|produces|manufactures) (?:paints|coatings|specialty chemicals|consumer electronics|networking hardware|optical systems))\b/i),
  rule('licensed-software', 'product', 'software', /\b(?:prevention|simulation|diagnostics|analytics|security|compliance|testing|management|automation|accounting|hospital|erp|crm) software\b/i),
  rule('financial-services', 'services', 'finance', /\b(?:financial (?:services (?:company|firm|provider)|institution)|(?:offers?|provides?|offering) (?:expert |global )?financial services|(?:buy|compare) (?:car,? |health,? |bike,? |term,? |travel,? |life,? |business |personal )*(?:and |& )?insurance|insurance (?:plans|policies)|licensed.{0,25}bank|personal banking|stock[ -]?brok(?:er|ing)|nbfc|investment (?:firm|organization)|wealth management (?:firm|services)|payment (?:processing|services))\b/i),
  rule('technology-transformation', 'services', 'it-services', /\b(?:digital engineering (?:company|partner)|ai (?:engineering|transformation) (?:company|partner)|(?:software|application) development (?:services|company)|it consulting|technology consulting|technology and business services|digital (?:services|consulting)|business process (?:management|services|outsourcing)|end[ -]to[ -]end it|customer experience services|legacy modernization)\b/i),
  rule('technology-operations', 'services', 'it-services', /\b(?:it field services|implementation (?:services|experts|partner)|managed services|ai native engineering|digital engineering|ai engineering for (?:the )?enterprise|business technology services|technology implementation|data engineering services)\b/i),
  rule('outsourced-operations', 'services', 'it-services', /\b(?:outsourcing services|technology and services leader|soc[ -]as[ -]a[ -]service|managed security|cloud services for|web development|software engineering services|(?:it|technology) support services|product design (?:and|&) development (?:firm|company))\b/i),
  rule('software-tools', 'product', 'software', /\b(?:simulation software|design software|planning (?:and analysis )?platform|observability platform|(?:no[ -]code|low[ -]code) (?:software|platform)|cybersecurity platform|cloud data platforms?|data platforms?|software[ -]driven cloud|compute platforms?|developer tools|digital experience platform|password manager|(?:voice )?ai agents? for|ai safety and research company|ai models and products)\b/i),
  rule('physical-technology', 'product', 'industrial', /\b(?:(?:our|manufactures?|develops?|builds?) (?:autonomous |advanced |industrial )?(?:drones?|uavs?|robots?|robotics|door locks|testing machines|scientific instruments|laboratory instruments)|develops and markets integrated systems)\b/i),
  rule('financial-operations', 'services', 'finance', /\b(?:(?:personal|education|home|student|business) loans?|loan (?:company|provider)|(?:apply|get) (?:for |instant |a )?loans?|brokerage (?:firm|services)|private markets firm|investment organization|invests on behalf|retirement accounts|trading and investing)\b/i),
  rule('engineering-firm', 'services', 'engineering', /\b(?:consulting engineers|engineering and operating firm|engineering (?:and|&) (?:construction|technology partner)|bim|procurement and project management|procurement (?:and|&) project management)\b/i),
  rule('telecom-services', 'services', 'telecom', /\b(?:telecom services|mobile (?:network operator|operator)|(?:fibre|fiber) broadband|internet service provider|communications (?:services|provider))\b/i),
  rule('transport-services', 'services', 'logistics', /\b(?:our airline|(?:book|international|domestic) flights|freight (?:services|company)|logistics (?:services|provider|company)|shipping (?:services|company)|courier (?:services|company)|transportation services)\b/i),
  rule('hospitality-services', 'services', 'hospitality', /\b(?:our (?:hotels|resorts|restaurants)|hotel (?:chain|group)|hospitality (?:company|group)|travel agency|tour operator)\b/i),
  rule('care-services', 'services', 'healthcare', /\b(?:healthcare (?:services|provider|delivery)|patient services|medical (?:care|services)|diagnostic (?:services|laborator(?:y|ies))|book doctor appointments)\b/i),
  rule('education-services', 'services', 'education', /\b(?:training (?:institute|provider|services)|education(?:al)? (?:services|institution)|tutoring|test preparation)\b/i),
  rule('vocational-training', 'services', 'education', /\b(?:vocational education|education and training|skill development courses|professional training|training courses)\b/i),
  rule('learning-services', 'services', 'education', /\b(?:courses|professional certifications|online learning|student learning|adaptive learning)\b/i),
  rule('physical-offering', 'product', 'industrial', /\b(?:(?:manufactures?|our|produces?|makes?) (?:own |industrial |precision )?(?:pumps|valves|actuators|cameras|computers|laptops|servers|batteries|solar panels|construction materials))\b/i),
  rule('consumer-offering', 'product', 'retail', /\b(?:biscuits|dairy|snacks|beverage alcohol|premium brands|online (?:dental )?store)\b/i),
  rule('media-offering', 'product', 'media', /\b(?:publisher of games|gaming app|live streaming|entertainment app|producers and providers of entertainment)\b/i),
  rule('professional-delivery', 'services', 'professional-services', /\b(?:market research|scientific (?:and corporate )?communications|communications company|innovation services|business growth strategies|expert consulting|supporting retailers|data management and support solutions)\b/i),
  rule('fitness-services', 'services', 'healthcare', /\b(?:gyms|fitness classes|sports bookings)\b/i),
  rule('retail-products', 'product', 'retail', /\b(?:retailer|our retail stores|consumer (?:goods|products) company|fashion brand|food and beverage (?:products|company))\b/i),
  rule('energy-services', 'services', 'energy', /\b(?:power generation company|energy (?:services|utility)|electric utility|renewable energy (?:services|developer))\b/i),
];

const NAME_RULES = [
  rule('name-staffing', 'staffing', 'recruitment', /\b(?:staffing|recruitment|recruiters|manpower)\b/i),
  rule('name-consultancy', 'consulting', 'professional-services', /\b(?:consulting|consultancy|advisory)\b/i),
  rule('name-finance', 'services', 'finance', /\b(?:bank|banking|insurance|finserv|financial services|finance|stock broking)\b/i),
  rule('name-pharmaceutical', 'product', 'healthcare', /\b(?:pharmaceuticals?|biopharma)\b/i),
  rule('name-semiconductor', 'product', 'semiconductors', /\bsemiconductors?\b/i),
  rule('name-care', 'services', 'healthcare', /\bhospitals?\b/i),
  rule('name-transport', 'services', 'logistics', /\b(?:airlines?|airways|logistics|shipping|courier)\b/i),
  rule('name-hospitality', 'services', 'hospitality', /\b(?:hotels?|resorts?|restaurants?)\b/i),
  rule('name-education', 'services', 'education', /\b(?:university|college)\b/i),
];

const empty = () => ({ businessModel: 'unclassified', industry: 'unclassified', rules: [], method: null });

export function inferCompanyProfile({ name = '', title = '', description = '', industries = [] } = {}) {
  if (/^(?:just a moment|access denied|attention required|checking your browser|security verification|domain for sale|forbidden|404\b|page not found)/i.test(title.trim())
    || /\b(?:this domain (?:is )?for sale|buy this domain|domain parking)\b/i.test(`${title} ${description}`)) return empty();
  const hiringCopy = /\b(?:careers|job search|job openings)\b/i.test(title)
    || /^(?:we(?:'re| are)? hiring|we hire|find (?:your )?next job|discover career opportunities|browse available job|join (?:our|the) team|we (?:are )?looking for)\b/i.test(description.trim());
  const text = hiringCopy ? '' : [title, description, ...industries].join('. ').replace(/\s+/g, ' ');
  const match = WEBSITE_RULES.find(item => item.pattern.test(text));
  if (match) return { businessModel: match.businessModel, industry: match.industry, rules: [match.id], method: 'website-rules' };
  const nameMatch = NAME_RULES.find(item => item.pattern.test(normalizeCompanyProfileName(name)));
  if (/\b(?:software|platform|saas)\b/i.test(name)) return empty();
  return nameMatch
    ? { businessModel: nameMatch.businessModel, industry: nameMatch.industry, rules: [nameMatch.id], method: 'name-rules' }
    : empty();
}
