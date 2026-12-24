export interface OcmSeedMcqQuestion {
  uuid: string;
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  explanation: string;
}

export interface OcmSeedMcqTest {
  testGroupId: string;
  subjectId: 'ocm';
  chapterNumber: number;
  chapterName: string;
  testTitle: string;
  timeLimitMinutes: number;
  totalMarks: number;
  negativeMarking: false;
  maxAttempts: 1;
  questions: OcmSeedMcqQuestion[];
}

export const OCM_CHAPTER_MCQ_TESTS: readonly OcmSeedMcqTest[] = [
  {
    testGroupId: 'ocm-ch4-mcq',
    subjectId: 'ocm',
    chapterNumber: 4,
    chapterName: 'Forms of Business Organisation - 1',
    testTitle: 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)',
    timeLimitMinutes: 15,
    totalMarks: 15,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '50000000-0004-4000-8000-000000000001',
        question:
          'According to Prof. J. Hansen, a sole proprietorship is a type of business unit where one person is solely responsible for providing capital, for bearing the risk of the enterprise, and for the risk of ___.',
        options: ['management', 'ownership', 'distribution', 'registration'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'Prof. J. Hansen defines a sole proprietorship as a business unit where one person is solely responsible for providing capital, bearing the risk of the enterprise, and bearing the risk of ownership.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000002',
        question:
          'Under the ___ school of Hindu law, popular throughout India except Assam, Bengal, and parts of Odisha, a son gets equal rights along with his father in ancestral property by birth.',
        options: ['Mitakshara', 'Dayabhaga', 'Succession', 'Coparcenary'],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under the Mitakshara school of Hindu law, only male family members inherit ancestral property and a son gets equal rights along with his father by birth. In contrast, Dayabhaga applies in Assam, Bengal, and parts of Odisha where both male and female members can be coparceners.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000003',
        question:
          'A partner who contributes capital and shares in profits and losses of the business, but does not take part in the day-to-day working of the partnership firm, is known as a ___ partner.',
        options: ['Nominal', 'Secret', 'Active', 'Dormant'],
        correctAnswer: 'D',
        correctIndex: 3,
        difficulty: 'Medium',
        explanation:
          'A dormant (or sleeping) partner contributes capital and shares profits and losses, but does not actively participate in the conduct or management of the business.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000004',
        question:
          "The management of a co-operative society is governed by democracy, where every shareholder member has voting rights based on the rule of '___', regardless of the number of shares held.",
        options: [
          'One Share One Vote',
          'One Family One Vote',
          'One Member One Vote',
          'One Capital One Vote',
        ],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Medium',
        explanation:
          "Co-operative societies operate strictly on democratic principles where voting power is equal for all members on the basis of 'One Member One Vote', regardless of their capital contribution or number of shares held.",
      },
      {
        uuid: '50000000-0004-4000-8000-000000000005',
        question:
          'As per the Companies Act 2013, a Private Limited Company must have a minimum of ___ members and its maximum number of members is limited to 200.',
        options: ['2', '7', '10', '50'],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'According to the Companies Act 2013, a private limited company requires a minimum of 2 members and restricts its maximum membership count to 200 members.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000006',
        question:
          'In a Sole Trading Concern, the sole trader has unlimited liability, which implies that the law makes no distinction between personal property and ___ property of the sole trader.',
        options: ['joint', 'ancestral', 'public', 'personal'],
        correctAnswer: 'D',
        correctIndex: 3,
        difficulty: 'Medium',
        explanation:
          "Unlimited liability means that business property and personal property of the sole trader are treated as one and the same. If business assets are insufficient to settle liabilities, the sole trader's personal property can be attached to pay off business debts.",
      },
      {
        uuid: '50000000-0004-4000-8000-000000000007',
        question:
          'In India, registration of a partnership firm is optional under the Indian Partnership Act, 1932, except in the state of ___, where registration is compulsory.',
        options: ['Gujarat', 'Maharashtra', 'West Bengal', 'Tamil Nadu'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'Registration of a partnership firm is not mandatory across India under the Indian Partnership Act 1932, but it has been made compulsory specifically in the state of Maharashtra.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000008',
        question:
          "In a Joint Hindu Family Business, the senior-most family member who manages and controls the business is called 'Karta', while all other family members who acquire joint ownership by birth are called ___.",
        options: ['Proprietors', 'Directors', 'Coparceners', 'Trustees'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Medium',
        explanation:
          'The senior-most member who manages the Joint Hindu Family business is known as Karta, while the remaining members of the family who get membership rights by birth are called coparceners.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000009',
        question:
          'A Consumer Co-operative Society protects consumers from exploitation and distributes its net profits among its members in the ratio of ___ made by them during the year.',
        options: ['purchases', 'shares held', 'capital contributed', 'votes cast'],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Consumer co-operative societies distribute their net profits among members based on the proportion or ratio of purchases made by each member during the financial year.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000010',
        question:
          'A Joint Stock Company enjoys perpetual succession because it has a separate legal entity, meaning the death, insolvency, or insanity of any member does not affect its ___.',
        options: [
          'registration fee',
          'statutory meeting',
          'minimum capital',
          'existence',
        ],
        correctAnswer: 'D',
        correctIndex: 3,
        difficulty: 'Medium',
        explanation:
          'Perpetual succession means that a joint stock company has an independent legal existence separate from its owners. Consequently, changes in membership due to death, retirement, or insolvency do not affect the continuous existence of the company.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000011',
        question:
          'A partner whose membership in the partnership firm is kept unknown to the general public, but who contributes capital, shares profits, and bears unlimited liability, is known as a ___ partner.',
        options: ['Nominal', 'Quasi', 'Secret', 'Sub-partner'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Hard',
        explanation:
          'A secret partner is one whose association with the firm is not disclosed to the public. However, like active partners, a secret partner contributes capital, shares in profits and losses, and bears unlimited liability for the debts of the firm.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000012',
        question:
          "Under Producer's Co-operatives, the specific type of society that undertakes to supply raw materials, tools, and machinery to member artisans while allowing them to work independently is called an ___ Co-operative.",
        options: [
          'Industrial Service',
          'Agricultural Processing',
          'Consumers Service',
          'Industrial Manufacturing',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          "Industrial Service Co-operatives are a category of Producer's Co-operatives in which the society supplies raw materials, equipment, and machinery to member artisans who produce goods independently and market their output through the society.",
      },
      {
        uuid: '50000000-0004-4000-8000-000000000013',
        question:
          'A Public Limited Company can start its actual business activities only after getting the Certificate of Commencement of Business, whereas a Private Limited Company can start business immediately after receiving the ___.',
        options: [
          'Statement in Lieu of Prospectus',
          'Certificate of Incorporation',
          'Articles of Association',
          'Statutory Clearance Certificate',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Hard',
        explanation:
          'A private company is authorized to commence its business activities immediately upon obtaining its Certificate of Incorporation, whereas a public limited company must complete additional statutory formalities and obtain a Certificate of Commencement of Business.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000014',
        question:
          'The Indian Partnership Act limits the maximum number of partners in a partnership firm to ___, restricting its capital-raising and expansion capacity compared to a Joint Stock Company.',
        options: ['20', '100', '200', '50'],
        correctAnswer: 'D',
        correctIndex: 3,
        difficulty: 'Hard',
        explanation:
          'According to statutory provisions under company/partnership regulations, a partnership firm cannot exceed the maximum prescribed limit of 50 partners, which restricts its capital contribution and growth.',
      },
      {
        uuid: '50000000-0004-4000-8000-000000000015',
        question:
          "In a Joint Stock Company, decision-making can be delayed because statutory procedures require that the notice of a shareholders' meeting, along with the agenda and proxy forms, must be sent a minimum of ___ days prior to the meeting.",
        options: ['7', '14', '21', '30'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Hard',
        explanation:
          'Company law regulations specify that a minimum notice of 21 days must be served to all shareholders before conducting a meeting, which contributes to procedural delays in decision-making.',
      },
    ],
  },
  {
    testGroupId: 'ocm-ch5-mcq',
    subjectId: 'ocm',
    chapterNumber: 5,
    chapterName: 'Forms of Business Organisation - II',
    testTitle: 'OCM - Chapter 5: Forms of Business Organisation - II (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '50000000-0005-4000-8000-000000000001',
        question:
          'Why is a Departmental Organisation unable to borrow money directly from the general public by issuing bonds or shares?',
        options: [
          'It has no separate legal status distinct from the government and operates through annual budget appropriations',
          'Its employees are governed by the Companies Act, 2013 rather than civil service rules',
          'It is prohibited from collecting any revenue from customers for utility services',
          'It is jointly owned by private institutional investors and foreign corporations',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'As explained in Section 5.2.1 (Features of Departmental Organisation) and the comparative chart on page 107, a Departmental Organisation has no separate legal existence distinct from the government and works as an integral part of a ministry. Because its funds come entirely from annual budget appropriations and its revenues go directly to the government treasury, it cannot borrow money from the public. (Ch. 5, Sec. 5.2.1 & Distinguish Table (pp. 97, 107))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000002',
        question:
          'Which factor primarily accounts for the lower operational efficiency often seen in Public Sector Organisations compared to Private Sector Organisations?',
        options: [
          'Lack of competitive spirit combined with bureaucratic delays in decision making',
          'Excessive dependence on capital raised from individual private shareholders',
          'Complete absence of government supervision over public utility services',
          'Restriction from operating in any industrial or commercial sector',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'According to the comparative study between Private Sector and Public Sector Organisations (Section 5.5 / Distinguish Table, p. 106), private enterprises achieve higher efficiency through a professional approach and quick decisions. In contrast, public sector efficiency tends to be low due to the lack of competitive spirit and decision-making delays caused by bureaucratic hurdles. (Ch. 5, Distinguish Table 1, Points 8-9 (p. 106))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000003',
        question:
          'How does the entry of a Multinational Corporation (MNC) generally affect entrenched local monopolies in a developing host country?',
        options: [
          'It introduces competition that compels domestic companies to improve product quality or lower their prices',
          'It legally bars domestic firms from producing any consumer goods in the host market',
          'It guarantees permanent monopoly profits to local producers through state protection',
          'It converts all private domestic monopolies into departmental government undertakings',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under Section 5.5.2 (Merits of Multinational Corporations - End of Local Monopolies, p. 104), the entry of MNCs creates healthy market competition in host countries. As a result, local monopolists can no longer continue exploitative practices and are forced to enhance product quality, improve operational efficiency, or reduce prices. (Ch. 5, Sec. 5.5.2 Merit 6 (p. 104))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000004',
        question:
          'A State Government plans to launch a clean-energy enterprise where it will hold 60% of the paid-up share capital and private investors will hold 40%, with the ability to revise company objectives by altering the Memorandum of Association without seeking legislative approval. Which form of organisation fits this plan?',
        options: [
          'Government Company',
          'Departmental Organisation',
          'Statutory Corporation',
          'Sole Trading Concern',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under Section 5.4 (Government Company, pp. 100-102), a partially owned Government Company requires at least 51% government shareholding while private concerns may hold up to 49%. Furthermore, Merit 3 (Easy to Alter, p. 102) explicitly notes that its objectives and powers can be changed simply by altering its Memorandum of Association without needing Parliament or Legislature approval. (Ch. 5, Sec. 5.4 & 5.4.2 Merit 3 (pp. 100-102))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000005',
        question:
          'A German engineering firm opens a manufacturing plant in Maharashtra, introducing high-precision automation to local engineers while transferring substantial annual profits back to its headquarters in Munich. Which merit and demerit of MNCs are demonstrated in this scenario?',
        options: [
          'Technical development in the host country and repatriation of profits',
          'End of local monopolies and rigid statutory legislative control',
          'Inflow of foreign capital and absence of separate legal entity',
          'Proper use of idle resources and lack of professional management',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'As outlined in Section 5.5.2 (Merit 4: Technical Development, p. 104), MNCs serve as vehicles for transferring advanced technology to host countries. Simultaneously, Section 5.5.3 (Demerit 2: Repatriation of Profits, p. 105) highlights that sending large profits back to the home country drains foreign exchange reserves of the host nation. (Ch. 5, Sec. 5.5.2 Merit 4 & 5.5.3 Demerit 2 (pp. 104-105))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000006',
        question:
          'In a partially owned Government Company in India, what is the maximum share capital percentage that private investors are allowed to hold?',
        options: ['49%', '51%', '35%', '25%'],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Under "Important Concepts - 3. Shareholding" in Section 5.4 (p. 101), a Government Company may be wholly owned (100% by government) or partially owned. In partially owned Government Companies, a minimum of 51% share capital must be held by the central or state government(s), leaving a maximum of 49% for private concerns. (Ch. 5, Sec. 5.4 Important Concepts 3 (p. 101))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000007',
        question:
          'Under what condition is a Statutory Corporation permitted to borrow funds either within India or outside the country?',
        options: [
          'Only after obtaining prior permission from the government',
          'Automatically without any permission because it has complete financial autonomy',
          'Only after converting its status into a private limited company',
          'By passing an ordinary resolution of its civil service staff union',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          "Section 5.3.1 (Feature 4: Financial Autonomy, p. 99) states that while a Statutory Corporation is free from routine government budget, accounting, and audit controls, its borrowing power has a specific safeguard: it can borrow money within and outside the country only after getting prior permission from the government. (Ch. 5, Sec. 5.3.1 Feature 4 (p. 99))",
      },
      {
        uuid: '50000000-0005-4000-8000-000000000008',
        question:
          'Consider the following two statements regarding a Statutory Corporation:\nStatement 1: Its objects and powers can be amended quickly by its Board of Directors without amending the underlying Act.\nStatement 2: Its employees are governed by the service rules laid down by the corporation rather than government civil service rules.\nWhich of the above statements is correct?',
        options: [
          'Only Statement 1 is correct',
          'Only Statement 2 is correct',
          'Both Statement 1 and Statement 2 are correct',
          'Neither Statement 1 nor Statement 2 is correct',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Hard',
        explanation:
          "Statement 1 is incorrect because Section 5.3.3 (Demerit 3: Rigid Structure, p. 100) clarifies that the objects and powers of a Statutory Corporation are defined by a Special Act and can only be changed by amending that Statute in Parliament or the State Legislature. Statement 2 is correct as per Section 5.3.1 (Feature 3, p. 99) and Table 2 (p. 107), which confirm staff are recruited and governed by the corporation's own rules. (Ch. 5, Sec. 5.3.1 Feature 3 & 5.3.3 Demerit 3 (pp. 99-100, 107))",
      },
      {
        uuid: '50000000-0005-4000-8000-000000000009',
        question:
          'Which statement accurately distinguishes a Government Company from a Statutory Corporation as per the textbook?',
        options: [
          'A Government Company can raise funds by issuing shares to the public, whereas a Statutory Corporation borrows from the public by way of bonds',
          'A Government Company has no separate legal entity, whereas a Statutory Corporation is a separate legal entity',
          'A Government Company is created by a Special Act of Parliament, whereas a Statutory Corporation is registered under the Companies Act, 2013',
          'A Government Company is strictly bound by civil service rules for all staff, whereas a Statutory Corporation appoints civil servants only',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'As shown in Distinguish Table 3 (Statutory Corporation and Government Companies, Point 6: Borrowing Power, p. 108), a Statutory Corporation can borrow funds from the public by floating bonds, whereas a Government Company can raise funds through debt or by issuing shares to the public. All other options reverse the legal status, formation law, or staffing rules of the two forms. (Ch. 5, Distinguish Table 3, Points 1-6 (p. 108))',
      },
      {
        uuid: '50000000-0005-4000-8000-000000000010',
        question:
          "A financially dominant MNC enters a host country's soft-drink market and deliberately sustains heavy losses for four years by undercutting prices until local competitors shut down, then establishes a monopoly. Which specific demerit of MNCs does this textbook scenario highlight?",
        options: [
          'Misuse of mighty status',
          'Selfish promotion of alien culture',
          'Exploitation of natural resources',
          'Political interference in host government',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'Although soft drinks are mentioned under "Selfish Promotion of Alien Culture," the deliberate strategy of bearing prolonged losses using vast financial strength to wipe out local competitors and achieve a monopoly is specifically defined in Section 5.5.3 (Demerit 5, p. 105) as "Misuse of Mighty Status." Understanding this exact distinction avoids falling for surface keyword traps. (Ch. 5, Sec. 5.5.3 Demerit 5 (p. 105))',
      },
    ],
  },
  {
    testGroupId: 'ocm-ch6-mcq',
    subjectId: 'ocm',
    chapterNumber: 6,
    chapterName: 'Institutes Supporting Business',
    testTitle: 'OCM - Chapter 6: Institutes Supporting Business (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '50000000-0006-4000-8000-000000000001',
        question:
          'Through what mechanism does SIDBI deliver "Indirect Finance" to support Micro, Small and Medium Enterprises?',
        options: [
          'By providing refinance facilities to commercial banks and State Level Financial Institutions',
          'By supplying raw materials directly to village artisans at subsidized prices',
          'By issuing equity shares to foreign institutional investors on behalf of small firms',
          "By collecting weekly household savings directly from women's Self Help Groups",
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          "In Section 6.2 (Feature 6: Different Forms of Finance, p. 120), SIDBI's Indirect Finance refers to offering indirect assistance by providing refinance to Banks and State Level Financial Institutions through its extensive branch network across India. This expands the overall supply of credit available to MSMEs. (Ch. 6, Sec. 6.2 Feature 6 (p. 120))",
      },
      {
        uuid: '50000000-0006-4000-8000-000000000002',
        question:
          'When farmers face severe distress due to droughts, floods, or crop failure, how does NABARD intervene to support them?',
        options: [
          'By refinancing commercial and cooperative banks so farmers can tide over the difficult period',
          'By providing interest-free international grants directly from the World Bank treasury',
          "By taking over ownership of farmers' agricultural land until harvests recover",
          'By replacing Regional Rural Banks with urban private-sector lending agencies',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Section 6.3 (Features of NABARD - 2. Refinancing Facilities, p. 122) explains that NABARD extends short-term, medium-term, and long-term credit to SCBs, LDBs, and RRBs. Specifically during natural calamities such as droughts, crop failure, and floods, NABARD helps farmers tide over their crisis by refinancing commercial and cooperative banks. (Ch. 6, Sec. 6.3 Feature 2 (p. 122))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000003',
        question:
          'Why do rural poor individuals often rely on Self Help Groups (SHGs) for credit even when SHG interest rates are slightly higher than bank rates?',
        options: [
          'Formal banks require recognized employment and collateral security, whereas SHGs lend on mutual trust with minimal or no documentation',
          'SHGs are legally barred by the RBI from asking borrowers to repay the principal amount',
          'Commercial banks are prohibited from operating in rural and semi-urban districts',
          'SHGs offer unlimited long-term corporate loans without any member contribution',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under Section 6.5 (Feature 8: Collateral Free Loan, p. 128), formal financial institutions often fail to reach the rural poor due to the lack of recognized employment and collateral. SHGs bridge this gap by extending small loans on mutual trust with minimal or no documentation, saving poor families from exploitative local moneylenders despite charging slightly higher interest than banks. (Ch. 6, Sec. 6.5 Feature 8 (p. 128))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000004',
        question:
          'Ramesh runs a small food-processing unit in Kolhapur and needs a bank loan for machinery, but he cannot furnish collateral security or a third-party guarantor. Which SIDBI-backed trust is specifically designed to enable eligible banks to grant him credit without third-party guarantee or collateral?',
        options: [
          'Credit Guarantee Fund Trust for Micro and Small Enterprises (CGTMSE)',
          'India SME Asset Reconstruction Company Ltd. (ISARC)',
          'SME Rating Agency of India Ltd. (SMERA)',
          'SIDBI Venture Capital Ltd. (SVCL)',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'As listed under Section 6.2 (Feature 4: Services to MSMEs - ii, p. 119), CGTMSE was created to implement the Credit Guarantee Scheme (CGS). Under this scheme, eligible lending banks and financial institutions extend credit facilities to micro and small enterprises without requiring third-party guarantees on collateral security. (Ch. 6, Sec. 6.2 Feature 4(ii) (p. 119))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000005',
        question:
          'The government of a poor developing nation seeks an interest-free loan for public healthcare clinics, while a private telecom startup in that same nation seeks private-sector investment financing and advisory support. Which two World Bank Group institutions address these respective needs?',
        options: [
          "IDA for the government's interest-free loan and IFC for the private startup's financing",
          "IBRD for the government's interest-free loan and ICSID for the private startup's financing",
          "MIGA for the government's interest-free loan and IBRD for the private startup's financing",
          "IFC for the government's interest-free loan and IDA for the private startup's financing",
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Section 6.6 (World Bank Introduction, p. 129) distinguishes the roles of the five World Bank Group organisations: the International Development Association (IDA) provides interest-free loans to governments of poor countries, while the International Finance Corporation (IFC) focuses on the private sector by providing investment financing and financial advisory services. (Ch. 6, Sec. 6.6 Introduction (p. 129))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000006',
        question:
          'With which premier institution did KVIC sign a Memorandum of Understanding (MoU) to obtain design support for packaging, marketing, communication, and publicity?',
        options: [
          'National Institute of Design (NID)',
          'Indian Institute of Management (IIM)',
          'National Bank for Agriculture and Rural Development (NABARD)',
          'Reserve Bank of India (RBI)',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'According to Section 6.4 (Features of KVIC - 5. Research and Development, p. 125), KVIC signed a Memorandum of Understanding (MoU) with the National Institute of Design (NID). This partnership provides professional design support services in packaging, marketing, communication, publicity, and disseminating materials to make Khadi products competitive. (Ch. 6, Sec. 6.4 Feature 5 (p. 125))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000007',
        question:
          "How are the 21 members of the World Bank's Board of Executive Directors chosen?",
        options: [
          '6 are appointed by the six largest shareholders (including India) and 15 are elected by the remaining member countries',
          'All 21 are appointed for five-year terms solely by the United Nations Economic Council',
          '11 are appointed by the USA and UK, while 10 are nominated by the IMF',
          'Each of the 189 member countries appoints one director on a rotating annual basis',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          "Section 6.6 (Feature 1: Organization and Structure, p. 130) specifies that the World Bank's Board of Executive Directors has 21 members. Six of them are appointed by the six largest shareholders - namely the USA, UK, Germany, France, Japan, and India - while the remaining 15 members are elected by the other member countries. (Ch. 6, Sec. 6.6 Feature 1 (p. 130))",
      },
      {
        uuid: '50000000-0006-4000-8000-000000000008',
        question:
          'Consider the following two statements:\nStatement 1: As per the National Urban Livelihood Mission (NULM), an SHG needs at least 5 members, and only one person from a family can join so more families can participate.\nStatement 2: NABARD inspects Regional Rural Banks and Cooperative Banks under the Banking Regulation Act, 1949, and advises the RBI on issuing licenses to Cooperative Banks.\nWhich of the above statements is correct?',
        options: [
          'Only Statement 1 is correct',
          'Only Statement 2 is correct',
          'Both Statement 1 and Statement 2 are correct',
          'Neither Statement 1 nor Statement 2 is correct',
        ],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Hard',
        explanation:
          'Both statements are directly supported by the textbook. Section 6.5 (Feature 2: Membership, p. 127) states that NULM requires at least 5 members in an SHG and limits membership to one person per family. Section 6.3 (Features 5 & 6 of NABARD, p. 122) confirms that NABARD inspects RRBs and Cooperative Banks under the Banking Regulation Act, 1949, and recommends license issuance to the RBI. (Ch. 6, Sec. 6.3 Features 5-6 & Sec. 6.5 Feature 2 (pp. 122, 127))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000009',
        question:
          'An MSME unit seeks global access to acquire emerging green manufacturing technology, while another MSME faces Non-Performing Asset (NPA) recovery issues. Which pair of SIDBI associates/subsidiaries serves these two distinct purposes?',
        options: [
          'ISTSL for green technology acquisition and ISARC for resolving MSME NPAs',
          'SMERA for green technology acquisition and SVCL for resolving MSME NPAs',
          'MUDRA for green technology acquisition and CGTMSE for resolving MSME NPAs',
          'SVCL for green technology acquisition and ISTSL for resolving MSME NPAs',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'Section 6.2 (Feature 4: Services to MSMEs, p. 119) outlines six distinct SIDBI associates/subsidiaries. India SME Technology Services Limited (ISTSL) serves as a global platform for acquiring new, emerging, and green technologies, whereas India SME Asset Reconstruction Company Ltd. (ISARC) is an Asset Reconstruction Company focused specifically on resolving NPAs in the MSME sector. (Ch. 6, Sec. 6.2 Feature 4(iv-v) (p. 119))',
      },
      {
        uuid: '50000000-0006-4000-8000-000000000010',
        question:
          'Which combination accurately states the two 2030 goals of the World Bank Group alongside the two institutions that strictly form "The World Bank" itself?',
        options: [
          'Extreme poverty below 3% (under $1.90/day) & bottom 40% income growth; comprising IBRD and IDA',
          'Extreme poverty below 5% (under $2.50/day) & bottom 25% income growth; comprising IBRD and IFC',
          'Zero extreme poverty (under $1.25/day) & bottom 50% income growth; comprising IDA and MIGA',
          'Extreme poverty below 3% (under $1.90/day) & top 40% export growth; comprising IFC and ICSID',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'Section 6.6 (p. 129) clarifies that while the World Bank Group includes five organisations, "The World Bank" itself comprises only two institutions: IBRD and IDA. Feature 2 (Goals, p. 130) defines its two 2030 targets as reducing extreme poverty (living on less than $1.90 a day) to no more than 3% and fostering income growth of the bottom 40% in every country. (Ch. 6, Sec. 6.6 Introduction & Feature 2 (pp. 129-130))',
      },
    ],
  },
  {
    testGroupId: 'ocm-ch7-mcq',
    subjectId: 'ocm',
    chapterNumber: 7,
    chapterName: 'Business Environment',
    testTitle: 'OCM - Chapter 7: Business Environment (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '50000000-0007-4000-8000-000000000001',
        question:
          'Why are a company\'s value system, mission, and human resources categorized as part of its "Internal Environment"?',
        options: [
          'They exist within the organisation and can generally be controlled by shareholders, managers, and employees',
          'They are imposed exclusively by foreign exchange markets and international treaties',
          'They remain completely identical for every business firm across all industries',
          'They are determined solely by the national legislature and judiciary',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'As explained in Section 7.3 (Dimensions of Business Environment - Internal Controllable Factors, pp. 140-141), internal factors such as value system, vision, mission, management structure, and human resources are shaped by policies decided by shareholders, managers, labour unions, and employees, making them generally controllable by the enterprise. (Ch. 7, Sec. 7.3 Internal Factors (pp. 140-141))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000002',
        question:
          'In what way does understanding the Business Environment help an enterprise achieve "Image Building"?',
        options: [
          'By showing sensitivity to the environment and meeting the expectations of consumers, government, and employees',
          'By shielding the enterprise from adopting any new technological innovations',
          'By eliminating the necessity for managers to continuously update their skills',
          'By converting private commercial assets into state-owned enterprises',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          "Section 7.2 (Importance of Business Environment - 4. Image Building, p. 140) states that environmental understanding improves a business organisation's public image by demonstrating sensitivity to the surroundings in which it operates and actively fulfilling the expectations of consumers, government, and employees. (Ch. 7, Sec. 7.2 Point 4 (p. 140))",
      },
      {
        uuid: '50000000-0007-4000-8000-000000000003',
        question:
          'Which group of indicators determines the "Economic Condition" of a country within the Economic Environment of business?',
        options: [
          'Gross Domestic Product (GDP), per capita income, capital availability, foreign trade growth, and capital market strength',
          'Customs, traditions, literacy level, life expectancy rate, and social class structure',
          'Climate, topographical features, mineral endowments, soil, and river systems',
          'Legislature law-making powers, judicial rulings, and political party ideologies',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under Section 7.3.4 (Economic Environment - Economic Condition, p. 143), the economic condition refers to the present state of the economy in a country or region and is specifically measured by its GDP, per capita income, availability of capital, growth of foreign trade, and strength of the capital market. (Ch. 7, Sec. 7.3.4 Economic Condition (p. 143))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000004',
        question:
          'An urban fitness startup rapidly expands gyms across cities as people become more health-conscious, whereas a software company\'s "Home Budget System" fails in rural areas because households reject it due to traditional customs. Which two elements of the Social Environment are shown respectively?',
        options: [
          'Social trends and social values',
          'Social aspect and legal framework',
          'Economic system and social aspect',
          'Technological environment and political ideology',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Section 7.3.2 (Social Environment, pp. 142-143) illustrates both concepts directly: growing health consciousness leading to gyms and fast food outlets in urban and semi-urban areas is a "Social trend," whereas the rejection of a Home Budget System in rural areas due to customs, ethics, and beliefs reflects "Social values." (Ch. 7, Sec. 7.3.2 Points 2 & 3 (pp. 142-143))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000005',
        question:
          'To curb political interference and instill capital market discipline, the government sells shares of a public sector enterprise to the general public and workers while introducing a Memorandum of Understanding (MOU) to improve performance. Which New Economic Policy instruments are being used?',
        options: [
          'Disinvestment and performance improvement through MOU under Privatization',
          'Abolition of industrial licensing and tax cuts under Globalization',
          'Quantitative import controls and currency restrictions under Liberalization',
          'Budgetary appropriation and state ownership under Socialism',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'As detailed in Section 7.4 (Privatization, pp. 145-146), the need for privatization includes less political interference, accountability, and capital market discipline. Two of its core mechanisms are disinvestment of selected public sector shares to the public and workers, and improving enterprise performance through the MOU (Memorandum of Understanding) system. (Ch. 7, Sec. 7.4 Privatization (pp. 145-146))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000006',
        question:
          'On which exact date did the Government of India introduce the New Economic Policy (commonly known as the LPG policy)?',
        options: [
          '24th July, 1991',
          '15th August, 1991',
          '1st April, 1991',
          '26th January, 1992',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Section 7.4 (New Economic Policy and Business, p. 145) notes that following the failure of post-independence industrial development policies, the Government of India formally introduced the New Economic Policy - comprising Liberalization, Privatization, and Globalization (LPG) - on 24th July, 1991. (Ch. 7, Sec. 7.4 Introduction (p. 145))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000007',
        question:
          'Which pair of legislations correctly matches each Indian business law with its original enactment year as stated under the Legal Environment section?',
        options: [
          "Workmen's Compensation Act (1923) and Competition Act (2002)",
          'Industrial Dispute Act (1969) and Standards of Weight and Measures Act (1947)',
          'Consumer Protection Act (2002) and Indian Contract Act (1923)',
          "Competition Act (1986) and Workmen's Compensation Act (1947)",
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          "Section 7.3.6 (Legal Environment, p. 144) lists six major laws influencing business in India: Indian Contract Act (1872), Workmen's Compensation Act (1923), Industrial Dispute Act (1947), Standards of Weight and Measures Act (1969), Consumer Protection Act (1986), and Competition Act (2002). Only Option A pairs the Acts with their exact original enactment years. (Ch. 7, Sec. 7.3.6 Legal Environment (p. 144))",
      },
      {
        uuid: '50000000-0007-4000-8000-000000000008',
        question:
          "Consider the following two statements:\nStatement 1: Within India's political system, the Judiciary holds primary authority for policy making, law making, and approving the national budget.\nStatement 2: Within a business's internal environment, the relationship between members of the Board of Directors and the chief executive is a critical element of Internal Power Relationship.\nWhich of the above statements is correct?",
        options: [
          'Only Statement 1 is correct',
          'Only Statement 2 is correct',
          'Both Statement 1 and Statement 2 are correct',
          'Neither Statement 1 nor Statement 2 is correct',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Hard',
        explanation:
          'Statement 1 is incorrect because Section 7.3.3 (Political Environment, p. 143) vests policy making, law making, and budget approval in the Legislature, whereas the Judiciary determines how the government works and defines the relationship between government and citizens. Statement 2 is correct as explicitly stated under Internal Factor 4 (Internal Power Relationship, p. 141). (Ch. 7, Sec. 7.3 Internal Factor 4 & Sec. 7.3.3 (pp. 141, 143))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000009',
        question:
          'After the 1991 reforms, state-owned enterprises could no longer depend indefinitely on government funds to cover losses and had to compete to survive. Which specific point under "Impact of New Economic Policy on Business" reflects this shift?',
        options: [
          'Discontinuation of budget support by the government',
          'Opening of basic telecommunication sectors',
          'Removing anti-export biasness',
          'Reduction in controls on foreign exchange',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'Section 7.5 (Impact of New Economic Policy on Business, pp. 146-147) lists nine specific impacts on business firms, Point 7 being "Discontinuation budget support by the government." The other three options are specific policy measures under Liberalization and Globalization in Section 7.4 (pp. 145-146) rather than Section 7.5 impacts. (Ch. 7, Sec. 7.5 Point 7 vs Sec. 7.4 (pp. 145-147))',
      },
      {
        uuid: '50000000-0007-4000-8000-000000000010',
        question:
          'A textile firm possesses strong brand equity, high production capacity, and an efficient distribution network, yet suddenly faces rising raw-material costs due to a currency depreciation and a new statutory packaging law. How are these four factors classified?',
        options: [
          'Brand equity, capacity, and distribution network are internal controllable factors; currency depreciation and the packaging law are external uncontrollable factors',
          'Brand equity and the packaging law are external uncontrollable factors; capacity and currency depreciation are internal controllable factors',
          'All four factors are external uncontrollable factors because they affect sales revenue',
          'Distribution network and production capacity are technological external factors; brand equity is a social external factor',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          "Section 7.3 (Other Internal Factors, p. 141) classifies Physical Assets and Facilities (production capacity, distribution logistics) and Marketing Resources (brand equity, distribution network) as Internal Controllable Factors. Conversely, currency fluctuations (Economic Environment) and statutory regulations (Legal Environment) are External Uncontrollable Factors beyond the firm's control (pp. 143-144). (Ch. 7, Sec. 7.3 Other Internal Factors & Sec. 7.3.4-7.3.6 (pp. 141, 143-144))",
      },
    ],
  },
  {
    testGroupId: 'ocm-ch8-mcq',
    subjectId: 'ocm',
    chapterNumber: 8,
    chapterName: 'Introduction to Management',
    testTitle: 'OCM - Chapter 8: Introduction to Management (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '50000000-0008-4000-8000-000000000001',
        question:
          'Although management is described as "intangible" and cannot be seen physically, how can its quality be experienced inside an organisation?',
        options: [
          'Through outcomes such as increased profit, smooth functioning, and achievement of desired goals',
          'By physically measuring the weight and volume of raw materials stored in the warehouse',
          'By inspecting the statutory incorporation seal kept with the company secretary',
          'By counting the total number of machines installed on the factory floor',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Under Section 8.2 (Characteristics of Management - 3. Management is Intangible, p. 155), management represents the collective efforts of managers synchronizing planning, organizing, decision making, directing, and controlling. While it cannot be seen physically, the results of sound management are experienced through increased profits, smooth operations, and goal achievement. (Ch. 8, Sec. 8.2 Point 3 (p. 155))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000002',
        question:
          'What does the characteristic "Management is Situational" mean for a manager handling organisational challenges?',
        options: [
          'A technique effective in one situation may not suit another, so decisions must consider situational priorities and conditions',
          'Management principles apply exclusively to profit-making factories and never to schools or hospitals',
          'Managers should ignore forecasting techniques and rely strictly on fixed, unchanging procedures',
          'All departmental managers must apply the exact same decision regardless of market changes',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Section 8.2 (Point 5: Management is Situational, p. 156) highlights that while management uses forecasting and established theories to make timely decisions, situational priorities and conditions must always be weighed. Consequently, a technique that succeeds in one circumstance may not be appropriate in another. (Ch. 8, Sec. 8.2 Point 5 (p. 156))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000003',
        question:
          'Why is Management categorized as a "social science" rather than a pure science like Physics or Mathematics?',
        options: [
          'It deals with human factors, making its observed results qualitative in nature rather than strictly accurate and quantitative',
          'It completely lacks any systematic body of knowledge or cause-and-effect relationships',
          'It cannot employ scientific methods of observation, data collection, or verification',
          'Its principles have zero applicability outside the country where they were formulated',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Under Section 8.4 (Management as a Science, p. 159), management exhibits scientific traits such as a systematic body of knowledge, scientific observation, cause-and-effect links, and universal principles. However, because it studies human behaviour rather than inert matter, its outcomes are qualitative and directional rather than exact and quantitative - making it a social science. (Ch. 8, Sec. 8.4 Management as a Science (p. 159))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000004',
        question:
          'In a manufacturing firm, Ms. Sneha prepares a 3-year action plan for the marketing department, trains new staff, and submits reports to the Managing Director. Meanwhile, Mr. Vikram inspects assembly-line machinery repairs and settles disputes among workers. Identify their respective management levels.',
        options: [
          'Ms. Sneha is at Middle Level Management and Mr. Vikram is at Lower Level Management',
          'Ms. Sneha is at Top Level Management and Mr. Vikram is at Middle Level Management',
          'Both Ms. Sneha and Mr. Vikram are at Lower Level Management',
          'Ms. Sneha is at Middle Level Management and Mr. Vikram is at Top Level Management',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Section 8.3 (p. 157) and the comparison table (p. 161) define preparing departmental action plans (1-5 years), training staff, and reporting to top management as Middle Level functions. Conversely, looking after machinery repairs and maintenance, settling subordinate disputes, and conducting quality checks belong to Lower Level (supervisory) management. (Ch. 8, Sec. 8.3 & Distinguish Table (pp. 157, 161))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000005',
        question:
          'Two store managers receive identical MBA training and use the same inventory software, yet one consistently builds a happier, higher-performing team through his own creative communication style and regular interpersonal practice. Which dimension of Management does this illustrate?',
        options: [
          'Management as an Art, because results vary across individuals due to personal skills, creativity, and abilities',
          'Management as a Profession, because entry to retail management is restricted by a statutory council',
          'Management as a Pure Science, because identical theories always produce identical quantitative results',
          'Management as a Static Process, because leadership styles never adapt to human situations',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'Section 8.4 (Management as an Art, pp. 158-159) explains that just as two singers or athletes with similar training achieve different results, managers differ in effectiveness due to Personal Skills, Creativity, Regular Practice, and Personal Abilities. Hence, applying knowledge through unique individual style demonstrates management as an Art. (Ch. 8, Sec. 8.4 Management as an Art (pp. 158-159))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000006',
        question:
          'From which two Latin words does the Italian root "maneggiare" (source of the English verb "manage") originate, and what do they mean?',
        options: [
          '"Manus" (hand) and "agere" (to act)',
          '"Mens" (mind) and "agere" (to rule)',
          '"Manus" (tool) and "regere" (to plan)',
          '"Magis" (great) and "actus" (to control)',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Section 8.1.1 (Meaning of Management, p. 154) traces the etymology of the English verb "manage" to the Italian word "maneggiare" (to handle, especially tools or a horse), which itself derives from two Latin words: "manus" meaning hand and "agere" meaning to act. (Ch. 8, Sec. 8.1.1 Meaning (p. 154))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000007',
        question:
          'According to the comparative table of Levels of Management, what are the respective promotion policies followed at Top, Middle, and Lower levels?',
        options: [
          'Top: Merit; Middle: Merit as well as seniority; Lower: Seniority preferred',
          'Top: Seniority; Middle: Merit only; Lower: Merit as well as seniority',
          'Top: Merit as well as seniority; Middle: Seniority preferred; Lower: Merit only',
          'Top: Merit; Middle: Seniority only; Lower: Merit only',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Medium',
        explanation:
          'In the Distinguish Table between Top Level, Middle Level, and Lower Level Management (Point 4: Promotion Policy, p. 161), promotion at Top Level is granted on merit, at Middle Level it is based on merit as well as seniority, and at Lower Level seniority is preferred. (Ch. 8, Distinguish Table, Point 4 (p. 161))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000008',
        question:
          'Consider the following two statements about Management as a Profession:\nStatement 1: Just like Chartered Accountants must register with ICAI, managers in India cannot manage any business without registering with a separate statutory council for managers.\nStatement 2: Management has not received full recognition as a profession like Medicine or Law because it lacks restricted entry, mandatory formal education, and a separate regulatory body.\nWhich of the above statements is correct?',
        options: [
          'Only Statement 1 is correct',
          'Only Statement 2 is correct',
          'Both Statement 1 and Statement 2 are correct',
          'Neither Statement 1 nor Statement 2 is correct',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Hard',
        explanation:
          'Statement 1 is incorrect because Section 8.4 (Point 4: Registration, p. 160) explicitly states that managers have no statutory registering body and may optionally join Chambers of Commerce. Statement 2 is correct: page 160 concludes that because anyone can work as a manager without compulsory formal education, restricted entry, or a separate governing council, management is not yet recognized as a full profession like Doctor or Lawyer. (Ch. 8, Sec. 8.4 Management as a Profession (p. 160))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000009',
        question:
          'Which management thinker defined management as "knowing exactly what is to be done and seeing that it is done in the best possible manner," emphasizing management as a science?',
        options: [
          'Fredrick Winslow Taylor',
          'Henry Fayol',
          'George Terry',
          'Mary Parker Follet',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'Section 8.1.2 (Definition 3, p. 155) quotes Fredrick Winslow Taylor\'s exact words and notes that per this definition, management is considered a science requiring exact knowledge of organisational goals and optimum resource use. Henry Fayol emphasized forecasting, organizing, commanding, coordinating, and controlling, while George Terry focused on planning, organizing, actuating, and controlling. (Ch. 8, Sec. 8.1.2 Definition 3 (p. 155))',
      },
      {
        uuid: '50000000-0008-4000-8000-000000000010',
        question:
          'Which statement accurately reflects the time frame, skill profile, and accountability across the three levels of management as stated in the textbook?',
        options: [
          'Lower-level management requires more technical skills, operates over a short term (up to 1 year), and is responsible to both Middle and Top Level Management',
          'Top-level management requires primarily technical skills, plans for 1 to 5 years, and submits work reports to Middle Level Management',
          'Middle-level management frames 5 to 20 year corporate policies and is directly accountable only to shareholders and society',
          'Lower-level management appoints departmental heads and issues policy directives upward to Top Level Management',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          'The comparative chart on pages 161-162 confirms that Lower Level Management requires more technical skills than other skills, considers a very short time frame (up to 1 year), and is responsible to both Middle and Top Level Management (Point 6, p. 162). Top Level plans for 5-20 years using conceptual skills and answers to shareholders, government, and society, while Middle Level plans for 1-5 years. (Ch. 8, Distinguish Table, Points 3, 5 & 6 (pp. 161-162))',
      },
    ],
  },
];
