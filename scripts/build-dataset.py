"""
Builds src/data/dataset.json from an Alfabet-style export: applications,
technologies and the application→technology relations, three .xlsx files.

  python3 scripts/build-dataset.py APPLICATION.xlsx Technologies.xlsx "App Tech rel.xlsx"

- Only technologies some application uses are kept.
- Names must be unique per type in Unify, so where several rows share a name
  the version is added ("CRM Opti Retail 2.0"); rows with the same name and
  version are one object.
- Capabilities come from name rules below, mapped onto the existing model in
  src/data/captree.json; applications without a rule of their own take the
  capabilities of the SAP business modules they use.
- Facts (lifecycle, dates, version, TIME, deployment, …) are taken from the
  export; the app fills every other attribute with made-up values.

Needs openpyxl. Deterministic: the same export gives the same file.
"""
import json, re, sys, zlib, collections, pathlib
import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAPTREE = json.loads((ROOT / 'src/data/captree.json').read_text())

def leaves(nodes):
    for n in nodes:
        if n.get('children'): yield from leaves(n['children'])
        else: yield n['name']
CAPS = set(leaves(CAPTREE))

def load(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    head = rows[0]
    return [dict(zip(head, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]

def text(v):
    return str(v).strip() if v not in (None, '') else None

def iso(v):
    return v.date().isoformat() if hasattr(v, 'date') else None

# ── Capability rules: first matching rules win, up to three capabilities ──

JUNK = {'fdyhbygdxc', 'sdgfvsdg', 'ufjkghk'}

# Names that say nothing about what the system does (bank system codes): a plausible guess each.
APP_OVERRIDES = {
    'AF Enterprise ConTrol': ['Accounting & Financial Close', 'Financial Planning & Analysis'], 'ALLFinance PISA': ['Financial Planning & Analysis'],
    'AppforAction': ['Work & Project Management'], 'ARBI': ['Governance, Risk & Compliance'], 'ARS AM': ['Accounting & Financial Close'],
    'ARS BV': ['Accounting & Financial Close'], 'BASE': ['Billing & Revenue Management'], 'Bookbuilder/Retailbuilder': ['Tax & Treasury'],
    'CAMS II': ['Customer Relationship Management'], 'CAPRICE': ['Tax & Treasury'], 'CARE': ['Case & Ticket Management'],
    'CCM Management Tool': ['Customer Messaging'], 'CCR': ['Governance, Risk & Compliance'], 'Compass': ['Business Intelligence'],
    'compas': ['Business Intelligence'], 'Corona': ['Governance, Risk & Compliance'], 'Credient': ['Billing & Revenue Management'],
    'CRES': ['Governance, Risk & Compliance'], 'DAGUM': ['Data Warehouse & Lake'], 'DANSYS': ['Billing & Revenue Management'],
    'EBIP': ['Billing & Revenue Management'], 'eldorado': ['Self-Service Portal'], 'eldorado again': ['Self-Service Portal'],
    'Emerging Market Systems': ['Tax & Treasury'], 'Empire': ['Enterprise Resource Planning'], 'EXIMBILLS': ['Billing & Revenue Management'],
    'FindeFix': ['Business Intelligence'], 'FIRE': ['Regulatory Reporting'], 'FIRE (Singapore)': ['Regulatory Reporting'],
    'FLAM': ['Data Transformation & Integration'], 'Fluffy Stuff': ['Corporate Services'], 'Fortris': ['Tax & Treasury'],
    'FrITS': ['IT Service Management'], 'FTAM': ['Integration Platform'], 'G2-ONLINE': ['Self-Service Portal'], 'GAA-POS': ['Digital Commerce'],
    'GEMS': ['Tax & Treasury'], 'GEVA': ['Billing & Revenue Management'], 'GGM': ['Governance, Risk & Compliance'],
    'GLOSS BUREAU': ['Tax & Treasury'], 'GOBA': ['Accounting & Financial Close'], 'Interim Solution CM': ['Customer Relationship Management'],
    'ITS/CPS': ['Billing & Revenue Management'], 'KBP': ['Customer Relationship Management'], 'KSK': ['Billing & Revenue Management'],
    'KSS-CC': ['Billing & Revenue Management'], 'KSS-PxFeed': ['Business Intelligence'], 'KSS-ZAK': ['Tax & Treasury'],
    'L-Aus': ['Billing & Revenue Management'], 'L-BASE': ['Billing & Revenue Management'], 'L-VK': ['Billing & Revenue Management'],
    'L-WERS': ['Billing & Revenue Management'], 'L-ZAS': ['Billing & Revenue Management'], 'ZAS': ['Billing & Revenue Management'],
    'Links': ['Document & Knowledge Management'], 'LTVT': ['Governance, Risk & Compliance'], 'METRO': ['Integration Platform'],
    'MyApp': ['Work & Project Management'], 'OEU': ['Accounting & Financial Close'], 'ONGUM': ['Data Warehouse & Lake'],
    'Optimity': ['Workforce Management'], 'PARADOX': ['Data Warehouse & Lake'], 'PDT': ['Software Development'],
    'PENTA': ['Financial Planning & Analysis'], 'PeriPeri': ['Digital Commerce'], 'Powerhouse': ['Business Intelligence'],
    'Prodi': ['Financial Planning & Analysis'], 'PS Global': ['Billing & Revenue Management'], 'RiVa': ['Governance, Risk & Compliance'],
    'rumba': ['Communication & Meetings'], 'RVS': ['Regulatory Reporting'], 'S-World': ['Self-Service Portal'],
    'SAP': ['Enterprise Resource Planning'], 'SAP CMS': ['Billing & Revenue Management'], 'SAP ERP': ['Enterprise Resource Planning'],
    'SAP First': ['Enterprise Resource Planning'], 'SAP@OptiRetail': ['Enterprise Resource Planning', 'Digital Commerce'],
    'SFIX': ['IT Service Management'], 'Spice-UP': ['IT Service Management'], 'TRAM': ['Tax & Treasury'], 'UBF': ['Billing & Revenue Management'],
    'UXC': ['Customer Experience & Voice'], 'V3': ['Accounting & Financial Close'], 'WAVE': ['Tax & Treasury'],
    'WBIFN': ['Business Intelligence'], 'WICE-USA': ['Customer Relationship Management'],
    'GenLManager': ['Accounting & Financial Close'], 'UserForum Data Retrieval': ['Document & Knowledge Management'],
    'WP-Notify': ['Tax & Treasury'], 'WPSBASE': ['Tax & Treasury'], 'WPSBASE Certificate': ['Tax & Treasury'], 'WPSERVE': ['Tax & Treasury'],
    'ZERMATT': ['Billing & Revenue Management'], 'ZORA': ['Regulatory Reporting'], 'ZVEING': ['Billing & Revenue Management'],
}

APP_RULES = [
    (r'payroll|paybix|paystat|paysys|micropay|symfonia|\badp\b|allsec', ['Core HR & Payroll']),
    (r'human resources|success ?factors|workday|personal files|\bhr\b|opti-sap hr|elster|gkv|relocation', ['Core HR & Payroll']),
    (r'recruit|tandemploy', ['Talent Acquisition']),
    (r'elearn|udemy|\bcourse\b|trainer', ['Learning & Development']),
    (r'qualtrics|headspace', ['Performance & Engagement']),
    (r'pension|insolvency', ['Compensation & Benefits']),
    (r'xactly', ['Compensation & Benefits', 'Customer Relationship Management']),
    (r'arbeitszeit|time management|apploye|planer|vacation|calendar', ['Workforce Management']),
    (r'survey|opinion|mafo|customer experience', ['Customer Experience & Voice']),
    (r'gainsight|rewards program', ['Customer Success']),
    (r'zendesk', ['Case & Ticket Management']),
    (r'interact|rapid reach', ['Customer Messaging']),
    (r'hubspot|marketing|marketeer|elead', ['Marketing Automation']),
    (r'crm|customer manag|salesforce|business partner|l-customer|gfm sales|sales & distribution', ['Customer Relationship Management']),
    (r'ecommerce|e-commerce|storefront|electronic shop', ['Digital Commerce']),
    (r'ebank|online24|online bill|portal|web$', ['Self-Service Portal']),
    (r'callsign|hooyu|socure|identi|agile access|passport', ['Identity & Access Management']),
    (r'ledger|\bgl\b|account\b|accounting|fi-?co|fi/co|financial/controlling|financial database|bysis|profit and loss|balance|reconcil|intellimatch|\btlm\b|l-account|common finance', ['Accounting & Financial Close']),
    (r'planning|simulation|strategic enterprise|corpoplanner|finance solution|turnover|position|profacts|asset management', ['Financial Planning & Analysis']),
    (r'\btax\b', ['Tax & Treasury']),
    (r'treasury|currency|\bfx\b|cash|precious metal|fund price|sungard|money market', ['Tax & Treasury']),
    (r'document processing|imaging|\bocr\b', ['Document Processing']),
    (r'trad|xetra|eurex|euromts|brokertec|fidessa|cognotec|front arena|fxall|rolfe|quote|boursys|investment|brokerage|stock|one source|imagine|vmarket|lse\b', ['Tax & Treasury']),
    (r'bloomberg|reuters|financial times|market data|marketview|announcements', ['Business Intelligence']),
    (r'swift|giro|cheque|debit|ec-cards|credit card|visionplus|\batm\b|standingorders|dtausz|payment|clearing|transaction|westclear|bill pay', ['Billing & Revenue Management']),
    (r'debtor|loan|credit|mortgage|deposit|savings|interest|certificate|banking|current account|car loan|simplydollars', ['Billing & Revenue Management']),
    (r'risk|risc|rating|watch ?list|lgd|continuity|countryrisk|guard', ['Governance, Risk & Compliance']),
    (r'legal report|regulatory|anno-fact|azv|euromzv|mesdta|meldewesen', ['Regulatory Reporting']),
    (r'\bbi\b|business intelligence|\bsas\b|^rep\b|reporting|analy|datamart', ['Business Intelligence']),
    (r'warehouse|data[ -]?store|data accessor|dataloader|data pool|database|\bdb\b', ['Data Warehouse & Lake']),
    (r'extracttransformload|\betl\b', ['Data Transformation & Integration']),
    (r'ai-miner|\bbrain\b|\bai\b|sap@ai', ['AI & Forecasting']),
    (r'procure|good buy|catbuy|purchase|material management', ['Procurement & Sourcing']),
    (r'fed ?ex|\btnt\b', ['Warehouse & Logistics']),
    (r'\beam\b|sap pm|\bplm\b', ['Manufacturing']),
    (r'master data|wagner classifier|classify', ['Master Data Management']),
    (r'aris|alfabet|planningit', ['Process Mining']),
    (r'sap ps|\bproj\b|project|openair|monday|prince', ['Work & Project Management']),
    (r'document|\bdms\b|\bavs\b|record|archive|knowledge|s-forms|forms', ['Document & Knowledge Management']),
    (r'mail|exchange|outlook|lotus|lync|skype|webex|groupware|google apps|telefon|mindalign', ['Communication & Meetings']),
    (r'eai|business connector|service consumer|enabler|enabling platform|batch|integration', ['Integration Platform']),
    (r'hotspot', ['Network Management']),
    (r'configuration|base os|\boss\b|revtool', ['IT Service Management']),
    (r'bookit|bookings', ['Travel & Expense']),
]

TECH_RULES = [
    (r'business partner', ['Customer Relationship Management']),
    (r'mambo', ['Document & Knowledge Management']),
    (r'sap pm\b', ['Manufacturing']),
    (r'payroll|\bpy-', ['Core HR & Payroll']),
    (r'personnel|employee central|organisation|organizational|hr adminstrative|human capital|benefits|\bhr\b', ['Core HR & Payroll']),
    (r'recruit', ['Talent Acquisition']),
    (r'learning|personnel development', ['Learning & Development']),
    (r'performance & goals', ['Performance & Engagement']),
    (r'compensation', ['Compensation & Benefits']),
    (r'time management|time data|time & travel', ['Workforce Management']),
    (r'travel', ['Travel & Expense']),
    (r'loan|bank accounting|bank customer|iban', ['Billing & Revenue Management']),
    (r'accounts? (payable|receiveable)|ledger|fi-aa|asset accounting|\bsap fi\b|\bsap co\b|cost|internal orders|activity based', ['Accounting & Financial Close']),
    (r'regulatory', ['Regulatory Reporting']),
    (r'purchas|procure|\bmm\b|mm-', ['Procurement & Sourcing']),
    (r'masterdata|master data|collaborative information', ['Master Data Management']),
    (r'\bsd\b|sd-|sales|crm|salesforce|force\.com|data\.com|einstein|commerce cloud|wice', ['Customer Relationship Management']),
    (r'marketing cloud', ['Marketing Automation']),
    (r'limesurvey', ['Customer Experience & Voice']),
    (r'payments', ['Billing & Revenue Management']),
    (r'cognos|business intelligence|\bbw\b|crystal|spotfire|tableau|arcplan|analysis server|essbase|sas\b|apama', ['Business Intelligence']),
    (r'warehouse|db2|oracle database|sql server|mysql|postgres|mongo|btrieve|psql|versant|\bdatabase\b|rds|information management system|terracotta|elastic', ['Data Warehouse & Lake']),
    (r'informatica|third party data exchange', ['Data Transformation & Integration']),
    (r'webmethods|tibco|websphere mq|business works|universal messaging|service bus|exchange infrastructure|anypoint|integration live|centrasite|orbix|tuxedo|travic|business connector|cloud connector|simple workflow', ['Integration Platform']),
    (r'amazon|aws|ec2|auto scaling|route 53|heroku|vpc|s3\b|citrix|cloudwatch', ['Cloud Infrastructure']),
    (r'ldap|passport|active directory|identity|iam|secureid|central user|novell identity', ['Identity & Access Management']),
    (r'symantec|threat|websense|security and acceleration|openssl|rsa envision', ['Endpoint & Threat Protection']),
    (r'exchange|outlook|lotus|communicator|communications server|\bses\b|email|google apps|winston', ['Communication & Meetings']),
    (r'sharepoint|documentum|livelink|knowledgemanagement|autonomy|kazeon|fast\b|intelligent document|acrobat|nautilus', ['Document & Knowledge Management']),
    (r'\bword\b|excel|powerpoint|office professional|\baccess\b|project\b', ['Work & Project Management']),
    (r'process|bpms|workflow foundation|solution manager', ['Process Mining']),
    (r'\.net|aspx|asp\b|java|j2ee|tomcat|jboss|weblogic|node|php|python|ruby|web\.py|visual basic|javascript|mongoose|xml spy|diffdog|salesforce dx|express\b|composite application|business framework|web application server|application server|internet transcation|forms & reports|sql server tools|jdbc|connector', ['Software Development']),
    (r'linux|windows|aix|hp-?ux|hp ux|z/os|os2|unix|x window|ubuntu|suse|tru64|server|poweredge|proliant|integrity|system z|zseries|pseries|xseries|cluster|power server|recovery manager|apache web|nginx|iis|internet information|ebs\b|ongum', ['Cloud Infrastructure']),
    (r'android|ios\b|iphone|galaxy|latitude|esprimo|precision|chrome|firefox|edge\b|internet explorer|rdp|sap gui|mobile', ['Network Management']),
    (r'enterprise portal|ep financial', ['Self-Service Portal']),
    (r'employee interaction', ['Case & Ticket Management']),
]

def caps_for(name, desc, rules):
    hay = f'{name} {desc or ""}'.lower()
    out = []
    for pattern, caps in rules:
        if re.search(pattern, hay):
            for c in caps:
                if c not in out: out.append(c)
        if len(out) >= 3: break
    return out[:3]

# ── Facts: what the export says, in terms the app matches against attributes ──

LIFECYCLE = {
    'Active': ['Active', 'Production', 'In use', 'Operational'],
    'Plan': ['Planned', 'Plan', 'Phase in', 'Pipeline'],
    'Retired': ['Retiring', 'Sunset', 'Phase out', 'Retired', 'End of life', 'Decommission Planned'],
}
DEPLOYMENT = {
    'Cloud-Based': ['SaaS', 'Cloud'], 'External Webpage': ['SaaS', 'Cloud'], 'Distributed': ['Hybrid'],
    'Client-Server': ['On-Premise', 'On premise'], 'Stand-Alone': ['On-Premise', 'On premise'], 'Mainframe': ['On-Premise', 'On premise'],
}
SOURCING = {
    'COTS – Configured': ['COTS', 'Commercial off-the-shelf', 'Buy', 'Commercial'],
    'COTS – Customized': ['COTS', 'Commercial off-the-shelf', 'Buy', 'Commercial'],
    'Bespoke': ['Custom', 'Bespoke', 'In-house', 'Build'],
}
VENDORS = [
    (r'^sap\b|^sap@|opti-sap|^sap', 'SAP'), (r'salesforce|force\.com|data\.com|einstein|heroku|marketing cloud|commerce cloud|tableau', 'Salesforce'),
    (r'microsoft|^ms |\.net|aspx|sharepoint|outlook|exchange|lync|skype|sql server|windows|excel|powerpoint|\bword\b|edge|internet explorer|\baccess\b|visual basic|active directory', 'Microsoft'),
    (r'oracle|weblogic|mysql|hyperion|tuxedo|java runtime|\bjre\b', 'Oracle'), (r'\bibm\b|lotus|websphere|cognos|db2|aix|z/os|ongum', 'IBM'),
    (r'amazon|aws|ec2|route 53|auto scaling', 'Amazon Web Services'), (r'google', 'Google'), (r'red ?hat|jboss', 'Red Hat'),
    (r'webmethods|apama|centrasite|terracotta|universal messaging|aris|alfabet|planningit|software ag', 'Software AG'),
    (r'tibco|spotfire', 'TIBCO'), (r'documentum|rsa ', 'Dell Technologies'), (r'\bdell\b', 'Dell'), (r'\bhp\b|proliant|tru64', 'HPE'),
    (r'opentext|livelink', 'OpenText'), (r'informatica', 'Informatica'), (r'adobe', 'Adobe'), (r'mozilla|firefox', 'Mozilla'),
    (r'apache|tomcat', 'Apache Software Foundation'), (r'mongo', 'MongoDB'), (r'symantec', 'Broadcom'), (r'citrix', 'Citrix'),
    (r'bloomberg', 'Bloomberg'), (r'reuters', 'Refinitiv'), (r'workday', 'Workday'), (r'zendesk', 'Zendesk'), (r'hubspot', 'HubSpot'),
    (r'xactly', 'Xactly'), (r'gainsight', 'Gainsight'), (r'udemy', 'Udemy'), (r'monday', 'monday.com'), (r'webex', 'Cisco'),
    (r'\badp\b', 'ADP'), (r'qualtrics', 'Qualtrics'), (r'fidessa', 'ION Group'), (r'sungard', 'FIS'), (r'sas\b', 'SAS'),
    (r'novell|suse', 'SUSE'), (r'ubuntu', 'Canonical'), (r'altova', 'Altova'), (r'nginx', 'F5'), (r'chrome|android', 'Google'),
    (r'iphone|\bios\b', 'Apple'), (r'galaxy', 'Samsung'), (r'fujitsu', 'Fujitsu'), (r'crystal|businessobjects', 'SAP'),
]

def vendor_of(name):
    low = name.lower()
    for pattern, vendor in VENDORS:
        if re.search(pattern, low): return vendor
    return None

def tech_category(name, typ):
    low = name.lower()
    for pattern, cat in [
        (r'database|db2|sql|mongo|btrieve|versant|rds|essbase|information management|warehouse|elastic|terracotta|recovery manager', 'Database'),
        (r'ldap|identity|iam|secureid|symantec|threat|websense|openssl|rsa|security|directory', 'Security'),
        (r'webmethods|tibco|mq\b|service bus|anypoint|integration|exchange infrastructure|connector|messaging|orbix|tuxedo|business works|centrasite|informatica|travic|data exchange|workflow', 'Integration'),
        (r'cognos|bw\b|business intelligence|crystal|spotfire|tableau|arcplan|analysis|sas\b|apama|analytics', 'Analytics'),
        (r'chrome|firefox|edge|explorer|javascript|android|ios\b|iphone|galaxy|office|excel|word|powerpoint|outlook|acrobat|gui|client|mobile|latitude|esprimo|precision|x window', 'Frontend'),
        (r'java|\.net|asp|php|python|ruby|node|j2ee|tomcat|jboss|weblogic|websphere|web\.py|express|application server|visual basic|framework', 'Backend'),
    ]:
        if re.search(pattern, low): return [cat]
    return ['Infrastructure'] if typ in (None, 'Infrastructure') else ['Backend']

def tech_status(state, standard):
    if state == 'Retired': return ['Sunset', 'Hold']
    if state == 'Plan': return ['Assess', 'Trial']
    return {'Not Permitted': ['Hold'], 'Approval Required': ['Trial'], 'Free For Use': ['Adopt']}.get(standard, ['Adopt'])

FALLBACK_NAMES: list = []

def compact(d):
    return {k: v for k, v in d.items() if v is not None and v != [] and v != '' and v != {}}

def version_text(v):
    t = text(v)
    return None if t is None or t.lower() in ('n/a', 'n.a.', '-', '?') else t

def main(app_path, tech_path, rel_path, out_path):
    apps, techs, rels = load(app_path), load(tech_path), load(rel_path)
    # Trashed rows and keyboard-mash test entries aren't part of the estate.
    apps = [a for a in apps if a['Status'] != 'Trash' and a['Name'].strip() not in JUNK]
    used = {r['Tech ID'] for r in rels}
    techs = [t for t in techs if t['ID'] in used]

    # Unify compares names without regard to case ("Bloomberg" and "BLOOMBERG" clash), so this does too.
    def final_names(rows):
        count = collections.Counter(r['Name'].strip().lower() for r in rows)
        names = {}
        for r in rows:
            base = r['Name'].strip()
            v = version_text(r['Version'])
            names[r['ID']] = f'{base} {v}' if count[base.lower()] > 1 and v else base
        return names
    app_name, tech_name = final_names(apps), final_names(techs)

    # Rows that end up with the same name, ignoring case, are one object: the first row's name and facts win.
    def merge(rows, names):
        out, first = {}, {}
        for r in rows:
            key = names[r['ID']].lower()
            first.setdefault(key, names[r['ID']])
            names[r['ID']] = first[key]
            out.setdefault(first[key], r)
        return out
    app_rows, tech_rows = merge(apps, app_name), merge(techs, tech_name)

    links = collections.defaultdict(set)   # app name → tech names
    users = collections.defaultdict(set)   # tech name → app names
    for r in rels:
        a, t = app_name.get(r['APP ID']), tech_name.get(r['Tech ID'])
        if a and t:
            links[a].add(t); users[t].add(a)

    tech_out = []
    for name, t in sorted(tech_rows.items(), key=lambda x: x[0].lower()):
        caps = caps_for(name, text(t['Description']), TECH_RULES)
        n = len(users[name])
        examples = sorted(users[name], key=str.lower)[:2]
        kind = f"{t['Type']} component" if t['Type'] else 'Technology'
        desc = text(t['Description']) or (f'{kind} used by {examples[0]}.' if n == 1 else f"{kind} used by {n} applications, including {' and '.join(examples)}.")
        tech_out.append(compact({
            'name': name,
            'description': desc[:1000],
            'capabilities': caps,
            'facts': compact({
                'version': version_text(t['Version']),
                'vendor': vendor_of(name) or text(t.get('ITP_MANUFACTURER')),
                'start': iso(t['StartDate']),
                'end': iso(t['EndDate']),
                'shortName': text(t['ShortName']),
                'enums': compact({
                    'lifecycle': LIFECYCLE.get(t['ObjectState']),
                    'status': tech_status(t['ObjectState'], t['SAG_StandardClassification']),
                    'category': tech_category(name, t['Type']),
                    'verification': ['Verified'] if t['Status'] == 'Approved' else ['Unreviewed', 'Needs review', 'Unverified'],
                }),
            }),
        }))
    tech_caps = {t['name']: t.get('capabilities', []) for t in tech_out}
    business = {name for name, t in tech_rows.items() if t['Type'] == 'Business' or name.startswith('SAP ')}

    app_out, inherited, fallback = [], 0, 0
    FALLBACK_NAMES.clear()
    FALLBACK = ['Billing & Revenue Management', 'Tax & Treasury', 'Accounting & Financial Close', 'Governance, Risk & Compliance', 'Business Intelligence', 'Customer Relationship Management']
    # A description on any version of an application describes them all.
    described = {}
    for a in apps:
        described.setdefault(a['Name'].strip(), text(a['Description']))
        if not described[a['Name'].strip()]: described[a['Name'].strip()] = text(a['Description'])
    for name, a in sorted(app_rows.items(), key=lambda x: x[0].lower()):
        desc = text(a['Description']) or described.get(a['Name'].strip())
        base = a['Name'].strip()
        caps = APP_OVERRIDES.get(name) or APP_OVERRIDES.get(base) or caps_for(name, desc, APP_RULES)
        if not caps:
            counted = collections.Counter(c for t in links[name] if t in business for c in tech_caps.get(t, []))
            caps = [c for c, _ in counted.most_common(2)]
            inherited += bool(caps)
        if not caps:
            caps = [FALLBACK[zlib.crc32(name.encode()) % len(FALLBACK)]]
            fallback += 1
            FALLBACK_NAMES.append(name)
        arch = text(a['SAG_ArchitectureType'])
        if not desc:
            kind = {'Cloud-Based': 'Cloud-based', 'Client-Server': 'Client-server', 'Stand-Alone': 'Stand-alone', 'Distributed': 'Distributed', 'Mainframe': 'Mainframe', 'External Webpage': 'Web-based'}.get(arch, 'Business')
            desc = f"{kind} application supporting {' and '.join(c.lower() if c[0].isupper() and c[1:].islower() else c for c in caps)}."
        rec = text(a['SAG_Recommendation'])
        app_out.append(compact({
            'name': name,
            'description': desc[:1000],
            'capabilities': caps,
            'techs': sorted(links[name], key=str.lower),
            'facts': compact({
                'version': version_text(a['Version']),
                'vendor': vendor_of(name),
                'start': iso(a['StartDate']),
                'end': iso(a['EndDate']),
                'shortName': text(a['ShortName']),
                'strategic': {'true': True, 'false': False}.get(text(a['SAG_StrategicApplication'])),
                'text': compact({
                    'development': text(a['SAG_DevelopmentType']) if text(a['SAG_DevelopmentType']) != 'Unknown' else None,
                    'authentication': text(a['SAG_Authentication']) if text(a['SAG_Authentication']) != 'Unknown' else None,
                    'architecture': arch,
                    'cloud': text(a['SAG_CloudStrategy']) if text(a['SAG_CloudStrategy']) != 'Unknown' else None,
                }),
                'enums': compact({
                    'lifecycle': LIFECYCLE.get(a['ObjectState']),
                    'time': [rec] if rec in ('Invest', 'Tolerate', 'Migrate', 'Eliminate') else (['Not rated'] if rec else None),
                    'deployment': DEPLOYMENT.get(arch),
                    'sourcing': SOURCING.get(text(a['SAG_DevelopmentType'])),
                    'verification': ['Verified'] if a['Status'] == 'Approved' else ['Unreviewed', 'Needs review', 'Unverified'],
                }),
            }),
        }))

    for item in app_out + tech_out:
        for c in item.get('capabilities', []):
            assert c in CAPS, (item['name'], c)
    # One record per line: reviewable in a diff, and small enough for the gates' file-size check.
    line = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    body = ',\n'.join
    pathlib.Path(out_path).write_text('{"apps":[\n' + body(line(a) for a in app_out) + '\n],"techs":[\n' + body(line(t) for t in tech_out) + '\n]}\n')
    caps_used = collections.Counter(c for x in app_out for c in x['capabilities'])
    print(f"{len(app_out)} applications ({inherited} took capabilities from their SAP modules, {fallback} got a fallback), "
          f"{len(tech_out)} technologies ({sum(1 for t in tech_out if not t.get('capabilities'))} without a capability), "
          f"{sum(len(x.get('techs', [])) for x in app_out)} app→tech links, {sum(len(x['capabilities']) for x in app_out) + sum(len(t.get('capabilities', [])) for t in tech_out)} capability links; "
          f"capabilities with no application: {sorted(CAPS - set(caps_used))}")
    print('fallbacks:', ', '.join(FALLBACK_NAMES))

if __name__ == '__main__':
    main(*sys.argv[1:4], sys.argv[4] if len(sys.argv) > 4 else ROOT / 'src/data/dataset.json')
