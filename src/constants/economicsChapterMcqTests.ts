export interface EconomicsSeedMcqQuestion {
  uuid: string;
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  explanation: string;
}

export interface EconomicsSeedMcqTest {
  testGroupId: string;
  subjectId: 'economics';
  chapterNumber: number;
  chapterName: string;
  testTitle: string;
  timeLimitMinutes: 10;
  totalMarks: 10;
  negativeMarking: false;
  maxAttempts: 1;
  questions: EconomicsSeedMcqQuestion[];
}

export const ECONOMICS_CHAPTER_MCQ_TESTS: readonly EconomicsSeedMcqTest[] = [
  {
    "testGroupId": "economics-ch6-mcq",
    "subjectId": "economics",
    "chapterNumber": 6,
    "chapterName": "Population in India",
    "testTitle": "Economics - Chapter 6: Population in India (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "60000000-0006-4000-8000-000000000001",
        "question": "India accounts for 17.5% of the world's population while occupying only 2.4% of the world's land area. Which demographic concept in Chapter 6 describes a situation where population growth exceeds the availability of natural resources?",
        "options": [
          "Underpopulation",
          "Overpopulation",
          "Optimum population",
          "Zero survival growth"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "According to Chapter 6 (Textbook p. 39, \"You should know\"), overpopulation occurs when population growth exceeds the availability of natural resources in a country. In contrast, underpopulation means natural resources exceed population growth, while optimum population reflects a balance between the two. India's 17.5% global population share on 2.4% land area creates intense pressure on land, agriculture, and basic amenities."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000002",
        "question": "In Thomas Robert Malthus's theory of population growth, why does a persistent imbalance arise between human population and food supply if left unchecked?",
        "options": [
          "Population grows in arithmetic progression while food supply grows in geometric progression",
          "Population grows in geometric progression while food supply grows in arithmetic progression",
          "Both birth rate and death rate decline simultaneously from the earliest stage",
          "Preventive checks automatically wipe out excess population through natural calamities"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "In his 1798 work \"An Essay on the Principle of Population\" (modified in 1803, Textbook p. 37), Malthus explained that population increases in geometric progression (2, 4, 8, 16, 32...) while food supply increases slowly in arithmetic progression (1, 2, 3, 4, 5...). Because population multiplies far faster than food production, an imbalance emerges. Malthus held that preventive checks like late marriage and moral restraint are more dependable than positive checks."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000003",
        "question": "How does the prevalence of the joint family system act as a cause of high birth rate in India according to Chapter 6?",
        "options": [
          "It legally lowers the minimum age of marriage below 18 years",
          "It removes individual financial responsibility for bringing up each child",
          "It restricts access to mid-day meals and primary schools in villages",
          "It forces rural households to migrate permanently to cities"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 6 (Textbook p. 39) identifies the joint family system as one of the eight major causes of India's high birth rate. In a joint family, expenses and childcare are pooled across the household rather than borne by individual parents alone. Because there is no direct individual financial responsibility, parents feel less economic pressure to limit family size."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000004",
        "question": "Suppose a country has a very large proportion of young working-age individuals (15-59 years) relative to dependents, enabling rapid expansion in manufacturing, IT services, and domestic demand. Which advantage highlighted in Chapter 6 is this economy experiencing?",
        "options": [
          "Son meta-preference",
          "Demographic dividend",
          "First stage of demographic transition",
          "Positive Malthusian check"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "As explained in Chapter 6 (\"You should know\", Textbook p. 41), demographic dividend occurs when the proportion of working people in the total population is high. This represents a high potential of human resources capable of boosting productivity, savings, and economic growth when supported by health and education. India enjoys demographic dividend as one of its major competitive advantages."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000005",
        "question": "A state government expands rural maternity hospitals, trains skilled birth attendants, and provides safe institutional deliveries across districts. Which specific demographic measure discussed in Chapter 6 declines directly as a result of these healthcare improvements?",
        "options": [
          "Maternal Mortality Rate (MMR)",
          "Net Sown Agricultural Area",
          "Legal age of marriage for males",
          "Literacy gender gap"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 6 (Textbook p. 39 & Glossary p. 74) defines Maternal Mortality Rate (MMR) as the ratio of maternal deaths per 1,00,000 live births during a given period. Expansion of medical and health facilities directly reduces deaths of women during maternity, bringing down the death rate. National Population Policy (NPP) 2000 aims to bring MMR below 100 per 1,00,000 live births."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000006",
        "question": "Which official authority in India compiles and publishes population statistics obtained through the decennial Census Survey?",
        "options": [
          "National Sample Survey Organization (NSSO)",
          "Office of the Registrar General and Census Commissioner of India",
          "National Disaster Management Authority (NDMA)",
          "Reserve Bank of India (RBI)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "According to Chapter 6 (Textbook p. 36), India's population is measured once every ten years through a nationwide census survey. All population statistics regarding size, growth rate, and demographic composition are compiled and published by the Office of the Registrar General and Census Commissioner of India. In 2011, India's recorded population stood at 121.02 crores."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000007",
        "question": "According to Table 6.1 and the trends analysed in Chapter 6, during which three-decade period did India experience \"Population Explosion\" with an average annual growth rate exceeding 2%?",
        "options": [
          "1911-1941",
          "1931-1961",
          "1971-2001",
          "2001-2011"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Table 6.1 and Trend 5 in Chapter 6 (Textbook pp. 36-37) show that between 1971 and 2001, India experienced \"population explosion\" because the average annual growth rate stayed above 2% across those three decades (2.2% in 1971 and 1981, and 2.1% in 1991). Thereafter, growth slowed down from 1.9% in 2001 to 1.4% in 2011."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000008",
        "question": "Consider the following two statements based on Chapter 6:\nStatement 1: According to Malthus, preventive checks such as late marriage and moral restraint are more dependable than positive checks for correcting population imbalance.\nStatement 2: India's Family Planning Programme launched in 1952 was renamed the Family Welfare Programme in the year 2000.\nWhich of the above statements is/are correct?",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Statement 1 is correct: Chapter 6 (Textbook p. 37) explicitly notes that out of preventive and positive checks, Malthus considered preventive checks more dependable. Statement 2 is incorrect because the Family Planning Programme (1952) was renamed as the Family Welfare Programme in 1979 (Textbook p. 40), whereas the National Population Policy (NPP) was introduced later in 2000."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000009",
        "question": "Using the 2011 figures in Table 6.2 of Chapter 6 (Birth Rate = 20.97 per 1,000 and Death Rate = 7.48 per 1,000), what was India's Survival Rate in 2011?",
        "options": [
          "13.49 per thousand",
          "14.60 per thousand",
          "28.45 per thousand",
          "11.49 per thousand"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Chapter 6 (Textbook p. 37) defines Survival Rate as the difference between Birth Rate and Death Rate (Survival Rate = Birth rate - Death rate), which reveals the actual rate of population growth. From Table 6.2 (p. 38), India's Birth Rate in 2011 was 20.97 and Death Rate was 7.48. Subtracting 7.48 from 20.97 yields 13.49 per thousand."
      },
      {
        "uuid": "60000000-0006-4000-8000-000000000010",
        "question": "Which set of benchmarks accurately represents the targets of India's National Population Policy (NPP), 2000 regarding Infant Mortality Rate (IMR), Maternal Mortality Rate (MMR), and population stabilisation?",
        "options": [
          "IMR below 47/1,000; MMR below 146/1,00,000; stable population by 2030",
          "IMR below 30/1,000; MMR below 100/1,00,000; stable population by 2045",
          "IMR below 64/1,000; MMR below 180/1,00,000; stable population by 2050",
          "IMR below 20/1,000; MMR below 50/1,00,000; stable population by 2035"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 6 (Textbook p. 41) lists the seven core features of the National Population Policy (NPP) 2000. It targets reducing IMR below 30 per 1,000 live births, bringing MMR below 100 per 1,00,000 live births, achieving universal child immunization, providing free compulsory schooling up to age 14, delaying girls' marriage (not earlier than 18 and preferably after 20), and stabilizing population by 2045."
      }
    ]
  },
  {
    "testGroupId": "economics-ch7-mcq",
    "subjectId": "economics",
    "chapterNumber": 7,
    "chapterName": "Unemployment in India",
    "testTitle": "Economics - Chapter 7: Unemployment in India (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "60000000-0007-4000-8000-000000000001",
        "question": "In Economics, unemployment is not merely being idle; it must be studied with respect to which four specific aspects mentioned in Chapter 7?",
        "options": [
          "Literacy level, family size, asset ownership, and inflation",
          "Nature, working age group, demand for and supply of labour, and prevailing wage rate",
          "Birth rate, death rate, migration speed, and bank deposits",
          "Export tariffs, foreign investment, calorie intake, and ration cards"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Under \"Meaning of Unemployment\" in Chapter 7 (Textbook p. 43), Economics studies unemployment specifically with respect to (a) nature of work, (b) working age group (15 to 59 years), (c) demand for and supply of labour, and (d) prevailing wage rate. Only people in the working age group who are able and willing to work at the prevailing wage yet find no job are counted as unemployed."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000002",
        "question": "How does Chapter 7 distinguish \"Voluntary Unemployment\" from \"Involuntary Unemployment\"?",
        "options": [
          "Voluntary unemployment occurs in villages, whereas involuntary unemployment occurs only in cities",
          "Voluntary unemployment is when a fit person chooses not to work, whereas involuntary unemployment occurs when willing workers find no jobs due to excess labour supply",
          "Voluntary unemployment lasts 5-7 months a year, whereas involuntary unemployment lasts 100 days",
          "Voluntary unemployment means zero marginal productivity, whereas involuntary unemployment means working 273 days"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "As stated in Chapter 7 (\"You should know\", Textbook p. 44), involuntary unemployment refers to a situation in which people are willing to work at the prevailing wage, but no work exists because labour supply exceeds labour demand. Voluntary unemployment is a form of self-unemployment where a person is physically fit to work yet unwilling to work."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000003",
        "question": "Why is \"Structural Unemployment\" described in Chapter 7 as a long-term phenomenon rather than a short-term disruption?",
        "options": [
          "It is triggered only by brief electricity blackouts or machinery repairs",
          "It occurs only during winter slack months in sugar factories",
          "It arises from drastic shifts in the economic structure causing a mismatch between workers' skills and available jobs",
          "It depends solely on workers temporarily waiting for higher salaries"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Chapter 7 (Textbook p. 45) explains that structural unemployment arises from drastic changes in a country's economic structure caused by policy shifts, capital shortages, or regional relocation of industries. Because workers' existing skills no longer match newly available jobs (such as horse-cart operators vs auto-rickshaws or manual typists vs computer operators), it persists over the long term."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000004",
        "question": "An automobile component plant in Pimpri-Chinchwad suspends its assembly line for twelve days because a critical stamping press breaks down and alloy steel deliveries are halted by a supplier strike. What type of industrial unemployment do the plant's workers experience during this halt?",
        "options": [
          "Frictional unemployment",
          "Cyclical unemployment",
          "Disguised unemployment",
          "Educated unemployment"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "According to Chapter 7 (Textbook p. 45), frictional unemployment is caused by temporary disruptions such as breakdown of machinery, power failure, shortage of raw materials, or strikes by workers. Unlike structural or cyclical unemployment, frictional unemployment is temporary in nature and resolves once production inputs and machinery are restored."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000005",
        "question": "A 21-year-old youth from a poor rural household in Vidarbha enrols in a Ministry of Rural Development placement-linked skill training programme designed to secure regular wage employment. Which specific government scheme in Chapter 7 matches this initiative?",
        "options": [
          "Swarna Jayanti Shahari Rozgar Yojana (SJSRY)",
          "Deen Dayal Upadhyaya Grameen Kaushalya Yojana (DDU-GKY) 2014",
          "Pradhan Mantri Rozgar Yojana (PMRY)",
          "Jawahar Rozgar Yojana (JRY)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 7 (Textbook p. 48) identifies Deen Dayal Upadhyaya Grameen Kaushalya Yojana (announced 23 September 2014) as a placement-linked skill training programme under the Ministry of Rural Development. It specifically targets rural youth from poor families aged 15-35 years to reduce poverty and provide sustainable regular-wage employment."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000006",
        "question": "Which age bracket defines the \"working age group\" used to measure unemployment in India according to Chapter 7?",
        "options": [
          "14 to 65 years",
          "15 to 59 years",
          "18 to 60 years",
          "21 to 58 years"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 7 (Textbook p. 43) defines unemployment as a situation in which people in the age group of 15 to 59 years are able and willing to work at the prevailing wage rate but are unable to get a job. This 15-59 bracket represents India's economically active working-age population."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000007",
        "question": "According to the National Sample Survey Organization (NSSO) norms cited in Chapter 7, how is a worker classified if they find work for 15 to 28 hours a week?",
        "options": [
          "Employed on a standard basis",
          "Completely unemployed",
          "Underemployed",
          "Voluntarily unemployed"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Under NSSO measurement norms in Chapter 7 (Textbook pp. 43-44), a person working less than 14 hours per week is treated as unemployed, a person working 15-28 hours a week is classified as underemployed, and a person working 8 hours per day for 273 days a year is considered employed on a standard basis."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000008",
        "question": "Consider the following two statements based on Chapter 7:\nStatement 1: The Employment Guarantee Scheme (EGS) was first introduced by the Government of Maharashtra on 28th March 1972 to provide productive rural employment.\nStatement 2: Under the Swarna Jayanti Shahari Rozgar Yojana (SJSRY), the Central and State governments share the programme cost in a 50:50 ratio.\nWhich of the above statements is/are correct?",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Statement 1 is accurate: Maharashtra pioneered the Employment Guarantee Scheme (EGS) on 28th March 1972, and its success inspired replication across other states (Textbook p. 47). Statement 2 is incorrect because under SJSRY (launched December 1997 for urban unemployed and underemployed), the Central Government shares 75% of the cost and the State Government shares 25% (Textbook p. 48)."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000009",
        "question": "Which sequence accurately reflects the restructuring and merger of rural self-employment programmes documented in Chapter 7?",
        "options": [
          "PMRY (1993) and EGS (1972) were merged into MGNREGS in October 2009",
          "IRDP and TRYSEM (1979) were restructured/merged into Swarnajayanti Gram Swarozgar Yojana (SGSY) in April 1999",
          "Jawahar Rozgar Yojana (1989) was merged into SJSRY in December 1997",
          "DDU-GKY (2014) was merged into Pradhan Mantri Kaushal Vikas Yojana in 2016"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 7 (Textbook pp. 47-48) notes that Swarnajayanti Gram Swarozgar Yojana (SGSY) was launched in April 1999 after restructuring the Integrated Rural Development Programme (IRDP) and allied schemes, and TRYSEM (initiated in 1979 to train 2 lakh rural youth annually) was also merged into SGSY in April 1999. Meanwhile, JRY (1989) was renamed Jawahar Gram Samrudhi Yojana (JGSY) in April 1999."
      },
      {
        "uuid": "60000000-0007-4000-8000-000000000010",
        "question": "Based on Table 7.1 (Extent of Unemployment in India, EPW 2014) and Section A(2) of Chapter 7, which period recorded the highest unemployment rate in the table, and roughly what share of the rural labour force is estimated to be disguisedly unemployed?",
        "options": [
          "2011-12 at 2.2%, with nearly 35% rural disguised unemployment",
          "2004-05 at 2.4%, with nearly 20% rural disguised unemployment",
          "1999-2000 at 2.2%, with nearly 12% rural disguised unemployment",
          "2009-10 at 2.1%, with nearly 40% rural disguised unemployment"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "In Table 7.1 (Textbook p. 45), India's unemployment rate was 2.0% (1993-94), 2.2% (1999-2000), peaked at 2.4% with 11.17 million unemployed in 2004-05, moved to 2.1% (2009-10), and stood at 2.2% (2011-12). Furthermore, Chapter 7 (p. 44) states that nearly 20% of India's rural labour force is estimated to be disguisedly unemployed due to overcrowding in agriculture."
      }
    ]
  },
  {
    "testGroupId": "economics-ch8-mcq",
    "subjectId": "economics",
    "chapterNumber": 8,
    "chapterName": "Poverty in India",
    "testTitle": "Economics - Chapter 8: Poverty in India (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "60000000-0008-4000-8000-000000000001",
        "question": "Why does Chapter 8 explain that \"Relative Poverty\" can be reduced through policy measures but can never be completely eradicated anywhere in the world?",
        "options": [
          "Because minimum calorie standards change every six months across villages",
          "Because relative poverty is judged by comparing unequal levels of income, wealth, and consumption across sections of society",
          "Because NITI Aayog defines relative poverty solely for developed countries",
          "Because food-grain subsidies automatically eliminate income differences"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 8 (Textbook p. 51) clarifies that relative poverty is measured by comparing relative standards of living-differences in income, wealth, consumption, and economic inactivity-between richer and poorer sections. Since some disparity in living standards exists in every country, relative poverty is a universal phenomenon that can be narrowed, unlike absolute poverty which can be completely eradicated."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000002",
        "question": "In Prof. Ragnar Nurkse's \"Vicious Circle of Poverty\" (Fig. 8.2), which sequential chain of factors keeps low-income economies trapped in low employment?",
        "options": [
          "Low per capita income -> High savings -> High investment -> Lower consumer demand",
          "Low per capita income -> Low savings -> Low capital formation -> Low investment -> Low production -> Less employment",
          "High inflation -> High exports -> High capital formation -> Less employment",
          "Low agricultural output -> Higher progressive taxes -> Higher rural credit -> Less employment"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Prof. Ragnar Nurkse's Vicious Circle of Poverty (Textbook pp. 53-54, Fig. 8.2) shows how poverty reproduces itself: Low National Income leads to Low Per Capita Income, which causes Low Savings, leading to Low Capital Formation, Low Investment, Low Production, and finally Less Employment-feeding back into Low National Income."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000003",
        "question": "How does the modern concept of \"Multi-dimensional Poverty\" enlarge upon the conventional definition of poverty in Chapter 8?",
        "options": [
          "It replaces food and shelter measurements with stock market indices",
          "It covers both material deprivations (health, education, roads, electricity, drinking water, sanitation) and non-material deprivation (social discrimination)",
          "It applies exclusively to industrial workers in Tier-II cities",
          "It considers only calorie intake while ignoring housing and healthcare"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 8 (Textbook p. 50) contrasts conventional poverty-limited to basic food, clothing, and shelter-with multi-dimensional poverty. Multi-dimensional poverty encompasses deprivation in both material dimensions (food, shelter, health, education, roads, electricity, safe water, sanitation) and non-material dimensions associated with social discrimination."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000004",
        "question": "Repeated droughts and debt push a small farmer's family from Marathwada to relocate to Mumbai, where they live in an unserviced settlement and earn irregular daily wages without social protection. Which process described in Chapter 8 does this scenario illustrate?",
        "options": [
          "Spillover of rural poverty driving urban poverty and growth of slums and the informal sector",
          "Progressive income taxation reducing urban inequality",
          "Financial inclusion through nationalised bank branches",
          "Optimum population balance raising rural productivity"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 8 (Textbook p. 52) states that urban poverty is largely attributed to the spillover effects of migration among the rural poor alongside lack of affordable housing, illiteracy, and slow industrial growth. This forced rural-to-urban migration expands urban slums and the unregulated informal sector."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000005",
        "question": "To ensure low-income households obtain essential food-grains at affordable rates during rising food prices while ensuring fair compensation for agricultural labourers, which pair of general poverty-eradication measures from Chapter 8 works together?",
        "options": [
          "Public Distribution System (PDS) and Minimum Wages Act (1948)",
          "Progressive Income Tax and Slum Rehabilitation",
          "Bank Nationalisation (1980) and Rural Electrification",
          "Family Welfare Programme and Higher Education Loans"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Under General Measures to Eradicate Poverty (Textbook p. 55), the Minimum Wages Act (passed in 1948 and revised periodically) ensures fair wages to agricultural and industrial workers, while the Public Distribution System (PDS) provides food-grains at highly subsidized rates through fair-price ration shops to guarantee food security."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000006",
        "question": "At what threshold did the World Bank define the International Poverty Line (at 2011 PPP prices), and what share of India's population lived below it according to Chapter 8?",
        "options": [
          "$1.25 per capita per day; 29.5% of India's population",
          "$1.90 per capita per day; 21.2% of India's population",
          "$2.50 per capita per day; 30.9% of India's population",
          "$3.10 per capita per day; 17.4% of India's population"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 8 (Textbook p. 52 & Glossary p. 73) notes that the World Bank defined the International Poverty Line at $1.90 per capita per day at 2011 prices on a Purchasing Power Parity (PPP) basis. Measured against this benchmark, 21.2% of India's population lived below the poverty line."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000007",
        "question": "According to the Expert Group chaired by Dr. C. Rangarajan (Report submitted June 2014, Table 8.1), what were the monthly per capita consumption expenditure poverty lines for rural and urban India in 2011-12?",
        "options": [
          "Rural: Rs. 816/month; Urban: Rs. 1,000/month",
          "Rural: Rs. 972/month; Urban: Rs. 1,407/month",
          "Rural: Rs. 1,120/month; Urban: Rs. 1,580/month",
          "Rural: Rs. 750/month; Urban: Rs. 1,200/month"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Table 8.1 in Chapter 8 (Textbook p. 53) presents the Rangarajan Committee's 2011-12 poverty estimates: a rural consumption expenditure poverty line of Rs. 972 per month (Rs. 32 per day per person, giving 30.9% rural poverty) and an urban line of Rs. 1,407 per month (Rs. 47 per day per person, giving 26.4% urban poverty), with a 29.5% overall poverty ratio."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000008",
        "question": "Consider the following two statements based on Chapter 8:\nStatement 1: The UN Sustainable Development Goals (SDGs), adopted in September 2015, contain 17 goals and 169 targets to be achieved by 2030, with SDG1 committed to ending poverty.\nStatement 2: To expand affordable credit and financial inclusion for the poor, India carried out nationalization of banks in 1952 and 1979.\nWhich of the above statements is/are correct?",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Statement 1 is correct (\"You should know\", Textbook p. 54): adopted in September 2015, the 17 UN SDGs have 169 targets for 2030, and India is a signatory committed to SDG1 (poverty eradication). Statement 2 is incorrect because nationalization of banks in India took place in 1969 and 1980 (Textbook p. 55), not 1952 and 1979."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000009",
        "question": "According to Table 8.2 (State-wise Poverty Ratios 2011-12, Economic Survey 2017-18) in Chapter 8, which states recorded the highest and lowest poverty ratios respectively, and what was Maharashtra's poverty ratio?",
        "options": [
          "Highest: Bihar (33.7%); Lowest: Punjab (8.3%); Maharashtra: 20.9%",
          "Highest: Chhattisgarh (39.9%); Lowest: Kerala (7.1%); Maharashtra: 17.4%",
          "Highest: Jharkhand (36.9%); Lowest: Himachal Pradesh (8.1%); Maharashtra: 16.6%",
          "Highest: Odisha (32.6%); Lowest: Andhra Pradesh (9.2%); Maharashtra: 14.7%"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Table 8.2 in Chapter 8 (Textbook p. 53) lists 2011-12 state-wise poverty ratios from the Economic Survey 2017-18. Among all listed states, Chhattisgarh recorded the highest ratio at 39.9% (followed by Jharkhand at 36.9% and Bihar at 33.7%), Kerala recorded the lowest at 7.1% (followed by Himachal Pradesh at 8.1%), and Maharashtra stood at 17.4%."
      },
      {
        "uuid": "60000000-0008-4000-8000-000000000010",
        "question": "Which set correctly summarizes all four objectives served by establishing a \"Poverty Line\" as outlined in Chapter 8?",
        "options": [
          "Setting bank interest rates, fixing import tariffs, measuring GST collections, and regulating stock exchanges",
          "Determining APL and BPL populations, identifying poor households via consumption expenditure, tracking poverty across time/regions, and estimating required anti-poverty expenditure",
          "Counting disguised rural workers, setting urban minimum wages, allocating rail budgets, and calculating birth rates",
          "Replacing progressive income tax, benchmarking export zones, auditing PSUs, and defining demographic transition stages"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 8 (Textbook p. 51) lists four exact objectives of the poverty line: (1) determining the population living Above Poverty Line (APL) and Below Poverty Line (BPL), (2) identifying the poor using household consumption expenditure, (3) tracking poverty over time and comparing across regions, and (4) estimating expenditure required for poverty alleviation programmes."
      }
    ]
  },
  {
    "testGroupId": "economics-ch9-mcq",
    "subjectId": "economics",
    "chapterNumber": 9,
    "chapterName": "Economic Policy of India Since 1991",
    "testTitle": "Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "60000000-0009-4000-8000-000000000001",
        "question": "Under the New Industrial Policy of 1991 described in Chapter 9, how did the fundamental role of the State in India's industrial economy transform?",
        "options": [
          "From an advisory observer to a strict controller of private production limits",
          "From a controller and regulator to a facilitator, co-ordinator, inspirer, and supervisor",
          "From a promoter of global trade to a sole monopoly owner of banking and insurance",
          "From a regulator of public units to an agency setting fixed commercial bank interest rates"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook p. 57) explains that the 1991 new industrial policy introduced radical reforms to unshackle India's industry from rigid bureaucratic controls. Instead of acting as a controller and regulator, the State shifted to playing the role of a facilitator, co-ordinator, inspirer, and supervisor."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000002",
        "question": "What is the core conceptual distinction between \"Liberalisation\" and \"Privatisation\" within the New Economic Policy of 1991?",
        "options": [
          "Liberalisation removes barriers to market freedom and competition, whereas privatisation transfers ownership or management/control from public to private sector",
          "Liberalisation applies only to rural farming, whereas privatisation applies only to foreign trade",
          "Liberalisation reserves industries for government monopolies, whereas privatisation bans foreign banks",
          "Liberalisation eliminates all taxes, whereas privatisation eliminates all imports"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook pp. 58-59) defines liberalisation as economic freedom-reducing or removing barriers in market mechanisms so producers and consumers act freely. Privatisation, by contrast, reduces public-sector involvement by transferring ownership, management, or control of public enterprises to the private sector."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000003",
        "question": "Under \"Major Failures\" of the 1991 Economic Policy in Chapter 9, why does the textbook state that the \"welfare aspect\" has taken a backseat?",
        "options": [
          "Because government stopped collecting income tax after 1991",
          "Because privatisation of essential services like health, communication, and education led to exorbitant charges and fees for profit maximisation",
          "Because farmers refused to diversify into horticulture and floriculture",
          "Because export incentives in Special Economic Zones lowered hospital funding"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Point 5 under \"Major Failures\" in Chapter 9 (Textbook p. 62) explains that privatisation of essential services such as healthcare, communication, and education resulted in exorbitant charges and fees driven by profit maximisation. Consequently, social welfare and affordable public access took a backseat."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000004",
        "question": "A large Indian manufacturing conglomerate with total assets of Rs. 140 crores wants to expand its plant capacity and merge with a smaller domestic firm in 1994 without needing prior Central Government clearance. Which pre-1991 legal hurdle was abolished to enable this decision?",
        "options": [
          "Foreign Exchange Management Act (FEMA)",
          "Monopolies and Restrictive Trade Practices (MRTP) Act of 1969",
          "Insurance Regulatory and Development Authority (IRDA) Act of 1999",
          "EXIM Trade Policy"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook pp. 57, 59) explains that under the MRTP Act of 1969, companies possessing assets of Rs. 100 crores or more were classified as MRTP firms and faced strict restrictions requiring Central Government approval for establishment, expansion, or mergers. Abolishing the MRTP Act under NEP 1991 freed large firms to take investment decisions based on market demand."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000005",
        "question": "When a persistently loss-making public sector enterprise is shut down as part of industrial restructuring, its retrenched employees and voluntary retirees are provided financial compensation and rehabilitation support. Which institution set up under Privatisation in Chapter 9 handles this responsibility?",
        "options": [
          "Securities and Exchange Board of India (SEBI)",
          "National Renewal Board (NRB)",
          "Special Economic Zone Authority (SEZ)",
          "Insurance Regulatory and Development Authority (IRDA)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "According to Chapter 9 (Textbook p. 59), while the Board of Industrial and Financial Reconstruction (BIFR) took decisions regarding sick PSUs (188 cases referred by end of 1996), closure threatened workers with joblessness. To address this, the government created the National Renewal Board (NRB) to provide compensation to retrenched workers and those seeking voluntary retirement."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000006",
        "question": "Which pair of crisis indicators accurately describes the condition of the Indian economy in mid-1991 immediately prior to adopting the New Economic Policy?",
        "options": [
          "Foreign currency assets barely covered two weeks of imports (June 1991) and annual inflation reached 16.7% (August 1991)",
          "Foreign exchange reserves covered six months of imports and inflation stood at 4.5%",
          "Fiscal surplus reached 5% of GDP and inflation dropped to 2.1%",
          "Capital account convertibility caused a 20% drop in import bills"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook p. 57) opens by detailing the severity of India's 1991 macroeconomic crisis: at the end of June 1991, foreign currency assets had shrunk to barely finance two weeks of imports, while the annual rate of inflation surged to 16.7% in August 1991 alongside persistent fiscal deficits."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000007",
        "question": "Under the liberalisation measures detailed in Chapter 9, on which exact date was SEBI established, and which legislation replaced FERA (1973)?",
        "options": [
          "SEBI established 12th April 1992; FERA replaced by FEMA (1999)",
          "SEBI established 1st January 1995; FERA replaced by IRDA (1999)",
          "SEBI established 15th March 1991; FERA replaced by MRTP (1999)",
          "SEBI established 2nd October 1992; FERA replaced by BIFR (1996)"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook p. 59 & Glossary p. 72) records that the Securities and Exchange Board of India (SEBI) was established on 12th April 1992 to protect securities investors and regulate the capital market. To bring flexibility to foreign exchange laws, the strict Foreign Exchange Regulation Act (FERA, 1973) was replaced by the Foreign Exchange Management Act (FEMA, 1999)."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000008",
        "question": "Consider the following two statements based on Chapter 9:\nStatement 1: To encourage small-scale sector units under the 1991 policy, their investment limit was increased from Rs. 1 crore to Rs. 5 crores.\nStatement 2: Under globalisation, India made the Rupee fully convertible for both current account and capital account transactions simultaneously.\nWhich of the above statements is/are correct?",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Statement 1 is correct: Chapter 9 (Textbook p. 57) states that the investment limit for small-sector units was raised from Rs. 1 crore to Rs. 5 crores to boost output, employment, and exports. Statement 2 is incorrect because India made the Rupee's flexible exchange rate fully convertible only on current account transactions (Textbook p. 61), not capital account transactions."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000009",
        "question": "Introduced by the Government of India in 2002, how do the eligibility criteria for \"Miniratna Category-I\" public sector companies differ from \"Miniratna Category-II\" companies?",
        "options": [
          "Category-I requires 5 consecutive years of profit with Rs. 100 crore revenue; Category-II requires 1 year of profit",
          "Category-I requires continuous profit for the last 3 years with pre-tax profit of Rs. 30 crores or more in at least one year; Category-II requires continuous profit for 3 years plus a positive net worth",
          "Category-I applies exclusively to private banks; Category-II applies exclusively to insurance companies",
          "Category-I was created in 2009 to build Indian MNCs; Category-II was restricted to railways and atomic energy"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 9 (Textbook p. 60) explains that Miniratna status was introduced in 2002 with two tiers: Miniratna Category-I PSUs must have earned profits continuously for the last three years with pre-tax profit of Rs. 30 crores or more in at least one of those three years; Miniratna Category-II PSUs must have made continuous profits for three years and maintain a positive net worth. Maharatna status came later in 2009."
      },
      {
        "uuid": "60000000-0009-4000-8000-000000000010",
        "question": "Which statement accurately reflects the evolution of Foreign Direct Investment (FDI) limits and compulsory industrial licensing under India's New Economic Policy as described in Chapter 9?",
        "options": [
          "FDI started at 26% and was capped at 49%, while 18 industries still require mandatory industrial licensing",
          "FDI was initially permitted up to 51% (later raised to 74% and 100% in specific industries), while compulsory licensing now applies to only four industries",
          "FDI was allowed only in railways and atomic energy, while agro-based units require compulsory licensing",
          "FDI was barred until 2002, when Maharatna companies were privatised"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 9 (Textbook p. 57) details both shifts: Industrial Policy 1991 initially allowed FDI up to 51% in high-priority industries, later raising the ceiling to 74% and then 100% for specific sectors. Meanwhile, delicensing abolished licences for most businesses-leaving only 18 strategic industries initially, and currently only 4 (electronic aerospace & defence equipment, industrial explosives, hazardous chemicals/drugs/pharma, and cigarettes)."
      }
    ]
  },
  {
    "testGroupId": "economics-ch10-mcq",
    "subjectId": "economics",
    "chapterNumber": 10,
    "chapterName": "Economic Planning in India",
    "testTitle": "Economics - Chapter 10: Economic Planning in India (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "60000000-0010-4000-8000-000000000001",
        "question": "Under the \"Features of Economic Planning\" in Chapter 10, how do \"Targets\" relate to \"Objectives\"?",
        "options": [
          "Objectives are temporary five-year adjustments, whereas targets are permanent constitutional laws",
          "Objectives are pre-determined broad goals, whereas a target is the concrete step fixed toward attaining those objectives",
          "Targets are prepared by private corporations, whereas objectives are set by foreign banks",
          "Objectives eliminate the need for any resource mobilisation or economic survey"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Features 3 and 4 of Economic Planning (Textbook p. 64) state that planning rests on realistic, flexible pre-determined objectives, while priorities are fixed by sectoral importance and a \"target\" serves as the concrete measurable step toward attaining those objectives."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000002",
        "question": "How does NITI Aayog's \"Decentralized Planning\" approach fundamentally differ from the planning process of the former Planning Commission?",
        "options": [
          "NITI Aayog allocates funds to ministries only if states surrender local taxation powers",
          "NITI Aayog restructures planning into a bottom-up model moving from village/local government level to the national level",
          "NITI Aayog restricts state participation exclusively to annual National Development Council meetings",
          "NITI Aayog removes Chief Ministers from national policy formulation"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Function 3 of NITI Aayog (Textbook p. 67) highlights Decentralized Planning: restructuring the planning process into a bottom-up model starting from village-level local governments up to the central government. By contrast, the Planning Commission limited state roles mainly to the NDC and annual Plan meetings (Comparison Table, p. 68)."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000003",
        "question": "Which principle of NITI Aayog combines joint Centre-State governance with healthy rivalry among States to achieve time-bound development goals?",
        "options": [
          "Deficit financing",
          "Co-operative and Competitive Federalism",
          "Plan Holiday flexibility",
          "Centralized project approval"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook p. 67 & Glossary pp. 70-71) explains that NITI Aayog operationalises Co-operative Federalism (Centre, States, and local bodies sharing governance) alongside Competitive Federalism (States competing with one another and the Centre to accelerate national development)."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000004",
        "question": "To fulfil the Service Delivery goals of the 12th Five Year Plan, a state transfers major welfare subsidies electronically into beneficiaries' Aadhaar-linked bank accounts while expanding rural bank access to 90% of households. What primary benefit does this Direct Benefit Transfer mechanism provide?",
        "options": [
          "It eliminates middlemen leakages in subsidy delivery and strengthens financial inclusion",
          "It shifts agricultural production toward heavy industrial machinery",
          "It replaces five-year plan periods with three-year rolling budgets",
          "It doubles the number of ex-officio Union Ministers in NITI Aayog"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Under Service Delivery targets of the 12th FYP (Textbook p. 66 & Glossary p. 71), providing banking access to 90% of households and shifting major subsidies to Aadhaar-linked Direct Benefit Transfer (DBT) aims directly to remove leakages in the delivery system and enhance financial inclusion."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000005",
        "question": "Under one of NITI Aayog's seven pillars, a focused development drive monitors lagging districts across Maharashtra and other states using Outcome Budgets and performance metrics to uplift nutrition, schooling, and basic infrastructure. Which pillar is being applied?",
        "options": [
          "Global Entrepreneurship Summit 2017",
          "Programme to transform identified Aspirational Districts",
          "Appraisal Document of the 1st Five Year Plan",
          "National Renewal Board compensation scheme"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook p. 66 & Glossary p. 70) lists \"Launching of Programme to transform identified aspirational districts\" as the 7th Pillar of NITI Aayog, targeting districts that have shown relatively lesser progress in key social indicators through data-driven monitoring and Outcome-Output Frameworks."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000006",
        "question": "Which economist defined economic planning as \"the making of major economic decisions such as what and how much to be produced, how, when and where it is to be produced... on the basis of a comprehensive survey of the economy as a whole\"?",
        "options": [
          "Mrs. Barbara Wooten",
          "Dr. H. D. Dickinson",
          "Prof. Ragnar Nurkse",
          "Prof. Amartya Sen"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 10 (Textbook p. 64) quotes two classic definitions: Dr. H. D. Dickinson defined economic planning as making major production and allocation decisions by a determinate authority based on a comprehensive survey of the economy, whereas Mrs. Barbara Wooten defined it concisely as \"a conscious and deliberate choice of economic priorities by some public authority.\""
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000007",
        "question": "When was the Resolution establishing NITI Aayog sanctioned, and when did its actual execution begin according to Chapter 10?",
        "options": [
          "Sanctioned 15th March 1950; execution started 1st April 1951",
          "Sanctioned 1st January 2015; actual execution started after completion of the 12th Five Year Plan in 2017",
          "Sanctioned 16th February 2015; execution started during the Plan Holiday (1990-92)",
          "Sanctioned 4th October 2017; execution started in January 2019"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook p. 66) notes that the Resolution of NITI Aayog was sanctioned on 1st January 2015 (with an amendment on 16th February 2015), but its actual execution commenced after the completion of the 12th Five Year Plan (which ended 31st March 2017 and was extended by 6 months to 4th October 2017 for ministerial appraisals)."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000008",
        "question": "Consider the following two statements based on Chapter 10:\nStatement 1: In NITI Aayog's organisational framework, both the Vice-Chairperson and the Secretary-rank Chief Executive Officer (CEO) are appointed by the Prime Minister.\nStatement 2: Just like the former Planning Commission, NITI Aayog has full statutory powers to frame binding policies for States and tie fund allocation to project approval.\nWhich of the above statements is/are correct?",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Statement 1 is accurate (Textbook p. 67): the Prime Minister serves as Chairperson and appoints the Vice-Chairperson as well as the CEO (Secretary rank) for a fixed tenure. Statement 2 is incorrect because the Comparison Table on p. 68 explicitly clarifies that unlike the Planning Commission, NITI Aayog is an advisory think-tank and does not have powers to frame policies."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000009",
        "question": "According to Table 10.1 (\"Five Year Plans at a Glance\", Chapter 10), which Five Year Plan experienced the widest shortfall between target and achieved growth rate, and which Five Year Plan immediately following 1991 exceeded its growth target?",
        "options": [
          "9th Plan had the widest shortfall; 10th Plan exceeded its target",
          "3rd Plan had the widest shortfall (2.7% achieved vs 5.6% target); 8th Plan exceeded its target (6.8% achieved vs 5.6% target)",
          "4th Plan had the widest shortfall; 11th Plan exceeded its target",
          "2nd Plan had the widest shortfall; 9th Plan exceeded its target"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "From Table 10.1 (Textbook p. 65), the 3rd Plan (1961-66) targeted 5.6% growth but achieved only 2.7%-a shortfall of 2.9 percentage points (larger than the 4th Plan's 2.4-point gap). Following the 1990-92 Plan Holiday, the 8th Plan (1992-97, \"To give dynamism to economy\") targeted 5.6% and achieved 6.8%."
      },
      {
        "uuid": "60000000-0010-4000-8000-000000000010",
        "question": "Which set of numerical benchmarks accurately reflects the official targets of India's 12th Five Year Plan (2012-2017) listed in Chapter 10?",
        "options": [
          "Real GDP growth 8%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 9% of GDP, 50 million non-farm jobs",
          "Real GDP growth 9%, Agriculture 5.0%, Manufacturing 12%, Infrastructure 6% of GDP, 30 million non-farm jobs",
          "Real GDP growth 8%, Agriculture 3.0%, Manufacturing 8%, Infrastructure 12% of GDP, 70 million non-farm jobs",
          "Real GDP growth 7.5%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 5% of GDP, 100 million non-farm jobs"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Chapter 10 (Textbook pp. 65-66) specifies these exact 12th FYP targets: 8% real GDP growth, 4.0% agricultural growth, 10% manufacturing/industrial growth, creating 50 million new non-farm work opportunities, reducing poverty head-count ratio by 10%, and raising infrastructure investment to 9% of GDP alongside 2.1% total fertility rate."
      }
    ]
  }
];
