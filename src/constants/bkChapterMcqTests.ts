export interface BkSeedMcqQuestion {
  uuid: string;
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  explanation: string;
}

export interface BkSeedMcqTest {
  testGroupId: string;
  subjectId: 'book-keeping';
  chapterNumber: number;
  chapterName: string;
  testTitle: string;
  timeLimitMinutes: 10;
  totalMarks: 10;
  negativeMarking: false;
  maxAttempts: 1;
  questions: BkSeedMcqQuestion[];
}

export const BK_CHAPTER_MCQ_TESTS: readonly BkSeedMcqTest[] = [
  {
    testGroupId: 'book-keeping-ch7-mcq',
    subjectId: 'book-keeping',
    chapterNumber: 7,
    chapterName: 'Depreciation (Only Straight Line Method)',
    testTitle: 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '80000000-0007-4000-8000-000000000001',
        question:
          "The word 'Depreciation' is derived from the Latin word __________, which means reduction.",
        options: ['Depretium', 'Credere', 'Debere', 'Ledger'],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          "In Book-Keeping and Accountancy, the term 'depreciation' originates from the Latin word 'Depretium'. The prefix 'De' signifies down or off and 'Pretium' means price or value, collectively denoting a reduction in the monetary value of an asset over time.",
      },
      {
        uuid: '80000000-0007-4000-8000-000000000002',
        question:
          'Depreciation is charged on __________ assets which are acquired by a business concern for permanent use in trading activity and not for resale.',
        options: ['Current', 'Fictitious', 'Fixed Tangible', 'Liquid'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'Business concerns purchase fixed tangible assets (such as Machinery, Building, Furniture, and Vehicles) for continuous operational use to generate revenue, rather than for immediate resale. Depreciation represents the gradual reduction in their book value.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000003',
        question:
          'The Straight Line Method of providing depreciation is also popularly known as the __________ Method.',
        options: ['Diminishing Balance', 'Fixed Instalment', 'Annuity', 'Revaluation'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Easy',
        explanation:
          'Under the Straight Line Method, an equal and fixed amount of depreciation is written off every year throughout the life of the asset. Because the annual amount charged remains constant (fixed), it is widely termed the Fixed Instalment Method or Original Cost Method.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000004',
        question:
          'Under the Straight Line Method, depreciation is calculated at a specific percentage on the __________ of the asset every year.',
        options: ['Written Down Value', 'Scrap Value', 'Original Cost', 'Market Price'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'A defining characteristic of the Straight Line Method is that the percentage rate of depreciation is consistently applied to the Original Cost (cost of acquisition plus incidental installation/freight charges) of the asset in every accounting year.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000005',
        question:
          'Under the Fixed Instalment Method, the annual amount of depreciation charged to the Profit and Loss Account remains __________ every year.',
        options: ['Increasing gradually', 'Decreasing gradually', 'Same (Fixed)', 'Zero'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'Because the percentage rate of depreciation is calculated on the fixed Original Cost of the asset each period, the actual rupee quantum of annual depreciation charged to the Profit and Loss Account remains uniform and unchanged across all financial years.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000006',
        question:
          'Depreciation Account is a __________ Account, and its annual balance is closed by transferring to the Profit and Loss Account at the end of each accounting year.',
        options: ['Personal', 'Real', 'Nominal', 'Representative Personal'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'Depreciation represents a business expense / loss arising from asset wear, tear, and passage of time. Under the golden rules of accounting, all expense and loss accounts are Nominal Accounts, which are debited when charged and closed by debiting Profit & Loss A/c.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000007',
        question:
          'The Original Cost of a Machinery includes its purchasing price plus __________ incurred to put the asset into working operation.',
        options: [
          'Annual insurance premiums paid after two years',
          'Incidental charges such as installation wages and freight',
          'Daily fuel and electricity costs',
          'Routine repair expenses incurred in subsequent years',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'As per Maharashtra State Board textbook rules, all capital expenses incurred up to the point the asset is installed and ready for initial operation (e.g. carriage, freight, transit insurance, import duty, and installation/fixation wages) are added to the purchase price to determine the total Original Cost.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000008',
        question:
          'If the annual amount of depreciation charged under the Straight Line Method is plotted on a graph paper, the resulting depreciation curve is __________.',
        options: [
          'Sloping downward from left to right',
          'Parallel to the X-axis',
          'Parallel to the Y-axis',
          'Sloping upward from left to right',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'In the comparison chart of Chapter 7, the textbook highlights that under the Straight Line Method, because the depreciation amount is constant each year, plotting the amount on the Y-axis against years on the X-axis yields a horizontal line parallel to the X-axis.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000009',
        question:
          'A firm following the Straight Line Method purchased a Machinery for ₹ 1,00,000 on 1st October 2022. If the financial year ends on 31st March 2023 and depreciation is charged @ 10% p.a., the amount of depreciation for the first financial year will be __________.',
        options: ['₹ 10,000', '₹ 5,000', '₹ 2,500', '₹ 7,500'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'At the time of calculating depreciation, the exact period for which the asset is used during the accounting year must be considered. From 1st Oct 2022 to 31st March 2023 is 6 months.\nFull Year Depreciation = ₹ 1,00,000 × 10% = ₹ 10,000 p.a.\nDepreciation for 6 Months = ₹ 10,000 × (6 / 12) = ₹ 5,000.',
      },
      {
        uuid: '80000000-0007-4000-8000-000000000010',
        question:
          'M/s Rubina Traders purchased a machine for ₹ 45,000 and spent ₹ 5,000 on its installation. The estimated working life of the machine is 10 years and its estimated scrap value at the end of 10 years is ₹ 10,000. Under the Straight Line Method, the annual depreciation amount and rate of depreciation are __________ respectively.',
        options: [
          '₹ 4,000 p.a. and 8% p.a.',
          '₹ 4,500 p.a. and 9% p.a.',
          '₹ 5,000 p.a. and 10% p.a.',
          '₹ 3,500 p.a. and 7% p.a.',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          '1. Total Original Cost = ₹ 45,000 + ₹ 5,000 = ₹ 50,000.\n2. Annual Depreciation = (Original Cost - Scrap Value) / Life = (₹ 50,000 - ₹ 10,000) / 10 = ₹ 40,000 / 10 = ₹ 4,000 p.a.\n3. Rate of Depreciation = (Annual Depreciation / Original Cost) × 100 = (₹ 4,000 / ₹ 50,000) × 100 = 8% p.a.',
      },
    ],
  },
  {
    testGroupId: 'book-keeping-ch8-mcq',
    subjectId: 'book-keeping',
    chapterNumber: 8,
    chapterName: 'Rectification of Errors',
    testTitle: 'BK - Chapter 8: Rectification of Errors (MCQ Test)',
    timeLimitMinutes: 10,
    totalMarks: 10,
    negativeMarking: false,
    maxAttempts: 1,
    questions: [
      {
        uuid: '80000000-0008-4000-8000-000000000001',
        question:
          'Rectification journal entries passed for two-sided errors are formally recorded in the __________.',
        options: ['Cash Book', 'Journal Proper', 'Purchase Day Book', 'Sales Day Book'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Easy',
        explanation:
          'In double-entry bookkeeping, transactions that cannot be recorded in specialized subsidiary books (like Cash Book or Purchase Book), such as rectifying journal entries for two-sided errors, are formally recorded in Journal Proper.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000002',
        question:
          'An error which arises when a business transaction is totally left out to be recorded in the books of accounts is called an __________.',
        options: [
          'Error of Commission',
          'Error of Principle',
          'Error of Complete Omission',
          'Compensating Error',
        ],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'An Error of Complete Omission occurs when a transaction is completely omitted from being entered in the books of prime entry. Neither debit nor credit effect is posted anywhere, so it does not disbalance the Trial Balance.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000003',
        question:
          'Transactions recorded in the books of accounts by violating fundamental rules and accounting principles are known as __________.',
        options: [
          'Errors of Omission',
          'Errors of Principle',
          'Errors of Commission',
          'Compensating Errors',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Easy',
        explanation:
          'Errors of Principle occur when transactions are recorded without following fundamental accounting rules, such as incorrectly classifying expenditure or receipts between Capital and Revenue items.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000004',
        question:
          'When a Trial Balance does not tally due to one-sided errors, the difference in total is temporarily transferred to a newly opened __________ Account.',
        options: ['Capital', 'Trading', 'Suspense', 'Profit and Loss'],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'Suspense Account is a temporary ledger account opened to balance the Trial Balance temporarily when total debits and credits do not match, pending the detection and rectification of one-sided errors.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000005',
        question:
          'When two or more accounting mistakes are committed in such a way that the net effect of these errors on debits and credits is nil, they are called __________.',
        options: [
          'Errors of Principle',
          'Errors of Commission',
          'Compensating Errors',
          'Errors of Omission',
        ],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Easy',
        explanation:
          'Compensating Errors occur when multiple mistakes are committed in such a manner that a wrong excess/short debit in one account is counterbalanced by a corresponding wrong excess/short credit in another account, making the net trial balance effect zero.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000006',
        question:
          'Clerical errors committed due to wrong mathematical totaling, wrong posting, or wrong carry-forward of day books are classified as __________.',
        options: [
          'Errors of Commission',
          'Errors of Principle',
          'Errors of Complete Omission',
          'Compensating Errors',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Easy',
        explanation:
          'Errors of Commission arise due to clerical mistakes in primary books, wrong totaling of subsidiary books (undercasting/overcasting), posting wrong amounts, or posting to the wrong side of an account.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000007',
        question:
          'An Error of Principle committed while writing the books of accounts __________ the agreement of the Trial Balance.',
        options: [
          'Always affects',
          'Does not affect',
          'Completely disbalances',
          'Partially affects',
        ],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'Errors of Principle do NOT affect the agreement of the Trial Balance because the correct numerical amount is posted on the correct side (Debit/Credit), even though it is placed in an incorrect account classification.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000008',
        question:
          'Wages of ₹ 3,000 paid for the installation of a new Machinery were debited to the Wages Account instead of the Machinery Account. This mistake is an example of an __________.',
        options: [
          'Error of Partial Omission',
          'Error of Commission',
          'Error of Principle',
          'Compensating Error',
        ],
        correctAnswer: 'C',
        correctIndex: 2,
        difficulty: 'Medium',
        explanation:
          'Installation wages paid to bring a new fixed asset into operational condition represent capital expenditure and must be debited to Machinery Account. Debiting it to Wages Account (revenue expense) treats a Capital item as a Revenue item, which is an Error of Principle.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000009',
        question:
          'One-sided errors located after the preparation of the Trial Balance are rectified in the Journal Proper with the help of the __________ Account.',
        options: ['Cash', 'Suspense', 'Nominal', 'Capital'],
        correctAnswer: 'B',
        correctIndex: 1,
        difficulty: 'Medium',
        explanation:
          'Before Trial Balance, one-sided errors are rectified by making direct notes/entries in the affected ledger account. However, once the Trial Balance has been prepared using a Suspense Account, all subsequent one-sided error rectifications must be passed via Journal Proper using the Suspense Account.',
      },
      {
        uuid: '80000000-0008-4000-8000-000000000010',
        question:
          'Sale of old office furniture for ₹ 3,500 was wrongly entered in the Sales Book. To rectify this two-sided error before preparing the Trial Balance, the correct rectifying entry in Journal Proper will be __________.',
        options: [
          'Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500',
          'Furniture A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500',
          'Cash A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500',
          'Suspense A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500',
        ],
        correctAnswer: 'A',
        correctIndex: 0,
        difficulty: 'Hard',
        explanation:
          '1. Wrong Entry Passed: Cash/Debtor A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500.\n2. Correct Entry Required: Cash/Debtor A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500.\n3. Rectifying Entry: To cancel wrong credit to Sales A/c, debit Sales A/c for ₹ 3,500; and to give correct credit to Furniture A/c, credit Furniture A/c for ₹ 3,500.\nRectifying Entry: Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500',
      },
    ],
  },
];
