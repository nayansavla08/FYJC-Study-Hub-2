-- Phase 43 Migration: Add Book-Keeping & Accountancy Chapter 7 & Chapter 8 Online MCQ Tests
-- Subject: Book Keeping ('book-keeping', 2 Chapters / 20 MCQs) | Std. XI (FYJC)
-- Settings: 10 Questions per Chapter | 10 Marks | 10 Minutes | No Negative Marking | 1 Attempt Only
-- Safe & Idempotent: Strictly ADDS missing tests without modifying or deleting any existing tests or results.

begin;

-- Ensure difficulty columns exist (already added in Phase 28, kept idempotent)
alter table if exists public.mcq_tests
  add column if not exists difficulty text not null default 'Medium';

alter table if exists public.mcq_questions
  add column if not exists difficulty text not null default 'Medium';

-- ----------------------------------------------------------------------------
-- BOOK KEEPING Chapter 7: Depreciation (Only Straight Line Method) (book-keeping-ch7-mcq)
-- ----------------------------------------------------------------------------
insert into public.mcq_tests (
  id,
  subject_id,
  test_group_id,
  test_title,
  time_limit_minutes,
  is_active,
  question,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  difficulty,
  explanation,
  created_at
)
select
  v.id,
  v.subject_id,
  v.test_group_id,
  v.test_title,
  v.time_limit_minutes,
  v.is_active,
  v.question,
  v.option_a,
  v.option_b,
  v.option_c,
  v.option_d,
  v.correct_answer,
  v.difficulty,
  v.explanation,
  now() - interval '2 seconds'
from (
  values
    ('80000000-0007-4000-8000-000000000001'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'The word ''Depreciation'' is derived from the Latin word __________, which means reduction.', 'Depretium', 'Credere', 'Debere', 'Ledger', 'A', 'Easy', 'In Book-Keeping and Accountancy, the term ''depreciation'' originates from the Latin word ''Depretium''. The prefix ''De'' signifies down or off and ''Pretium'' means price or value, collectively denoting a reduction in the monetary value of an asset over time.'),
    ('80000000-0007-4000-8000-000000000002'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'Depreciation is charged on __________ assets which are acquired by a business concern for permanent use in trading activity and not for resale.', 'Current', 'Fictitious', 'Fixed Tangible', 'Liquid', 'C', 'Easy', 'Business concerns purchase fixed tangible assets (such as Machinery, Building, Furniture, and Vehicles) for continuous operational use to generate revenue, rather than for immediate resale. Depreciation represents the gradual reduction in their book value.'),
    ('80000000-0007-4000-8000-000000000003'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'The Straight Line Method of providing depreciation is also popularly known as the __________ Method.', 'Diminishing Balance', 'Fixed Instalment', 'Annuity', 'Revaluation', 'B', 'Easy', 'Under the Straight Line Method, an equal and fixed amount of depreciation is written off every year throughout the life of the asset. Because the annual amount charged remains constant (fixed), it is widely termed the Fixed Instalment Method or Original Cost Method.'),
    ('80000000-0007-4000-8000-000000000004'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'Under the Straight Line Method, depreciation is calculated at a specific percentage on the __________ of the asset every year.', 'Written Down Value', 'Scrap Value', 'Original Cost', 'Market Price', 'C', 'Easy', 'A defining characteristic of the Straight Line Method is that the percentage rate of depreciation is consistently applied to the Original Cost (cost of acquisition plus incidental installation/freight charges) of the asset in every accounting year.'),
    ('80000000-0007-4000-8000-000000000005'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'Under the Fixed Instalment Method, the annual amount of depreciation charged to the Profit and Loss Account remains __________ every year.', 'Increasing gradually', 'Decreasing gradually', 'Same (Fixed)', 'Zero', 'C', 'Easy', 'Because the percentage rate of depreciation is calculated on the fixed Original Cost of the asset each period, the actual rupee quantum of annual depreciation charged to the Profit and Loss Account remains uniform and unchanged across all financial years.'),
    ('80000000-0007-4000-8000-000000000006'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'Depreciation Account is a __________ Account, and its annual balance is closed by transferring to the Profit and Loss Account at the end of each accounting year.', 'Personal', 'Real', 'Nominal', 'Representative Personal', 'C', 'Easy', 'Depreciation represents a business expense / loss arising from asset wear, tear, and passage of time. Under the golden rules of accounting, all expense and loss accounts are Nominal Accounts, which are debited when charged and closed by debiting Profit & Loss A/c.'),
    ('80000000-0007-4000-8000-000000000007'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'The Original Cost of a Machinery includes its purchasing price plus __________ incurred to put the asset into working operation.', 'Annual insurance premiums paid after two years', 'Incidental charges such as installation wages and freight', 'Daily fuel and electricity costs', 'Routine repair expenses incurred in subsequent years', 'B', 'Medium', 'As per Maharashtra State Board textbook rules, all capital expenses incurred up to the point the asset is installed and ready for initial operation (e.g. carriage, freight, transit insurance, import duty, and installation/fixation wages) are added to the purchase price to determine the total Original Cost.'),
    ('80000000-0007-4000-8000-000000000008'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'If the annual amount of depreciation charged under the Straight Line Method is plotted on a graph paper, the resulting depreciation curve is __________.', 'Sloping downward from left to right', 'Parallel to the X-axis', 'Parallel to the Y-axis', 'Sloping upward from left to right', 'B', 'Medium', 'In the comparison chart of Chapter 7, the textbook highlights that under the Straight Line Method, because the depreciation amount is constant each year, plotting the amount on the Y-axis against years on the X-axis yields a horizontal line parallel to the X-axis.'),
    ('80000000-0007-4000-8000-000000000009'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'A firm following the Straight Line Method purchased a Machinery for ₹ 1,00,000 on 1st October 2022. If the financial year ends on 31st March 2023 and depreciation is charged @ 10% p.a., the amount of depreciation for the first financial year will be __________.', '₹ 10,000', '₹ 5,000', '₹ 2,500', '₹ 7,500', 'B', 'Medium', E'At the time of calculating depreciation, the exact period for which the asset is used during the accounting year must be considered. From 1st Oct 2022 to 31st March 2023 is 6 months.\nFull Year Depreciation = ₹ 1,00,000 × 10% = ₹ 10,000 p.a.\nDepreciation for 6 Months = ₹ 10,000 × (6 / 12) = ₹ 5,000.'),
    ('80000000-0007-4000-8000-000000000010'::uuid, 'book-keeping', 'book-keeping-ch7-mcq', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 'M/s Rubina Traders purchased a machine for ₹ 45,000 and spent ₹ 5,000 on its installation. The estimated working life of the machine is 10 years and its estimated scrap value at the end of 10 years is ₹ 10,000. Under the Straight Line Method, the annual depreciation amount and rate of depreciation are __________ respectively.', '₹ 4,000 p.a. and 8% p.a.', '₹ 4,500 p.a. and 9% p.a.', '₹ 5,000 p.a. and 10% p.a.', '₹ 3,500 p.a. and 7% p.a.', 'A', 'Hard', E'1. Total Original Cost = ₹ 45,000 + ₹ 5,000 = ₹ 50,000.\n2. Annual Depreciation = (Original Cost - Scrap Value) / Life = (₹ 50,000 - ₹ 10,000) / 10 = ₹ 40,000 / 10 = ₹ 4,000 p.a.\n3. Rate of Depreciation = (Annual Depreciation / Original Cost) × 100 = (₹ 4,000 / ₹ 50,000) × 100 = 8% p.a.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
where not exists (
  select 1
  from public.mcq_tests existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

insert into public.mcq_questions (
  id,
  test_group_id,
  subject_id,
  test_title,
  time_limit_minutes,
  is_active,
  question_order,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  difficulty,
  explanation,
  created_at
)
select
  v.id,
  v.test_group_id,
  v.subject_id,
  v.test_title,
  v.time_limit_minutes,
  v.is_active,
  v.question_order,
  v.question_text,
  v.option_a,
  v.option_b,
  v.option_c,
  v.option_d,
  v.correct_answer,
  v.difficulty,
  v.explanation,
  now() - interval '2 seconds'
from (
  values
    ('80000000-0007-4000-8000-000000000001'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 1, 'The word ''Depreciation'' is derived from the Latin word __________, which means reduction.', 'Depretium', 'Credere', 'Debere', 'Ledger', 'A', 'Easy', 'In Book-Keeping and Accountancy, the term ''depreciation'' originates from the Latin word ''Depretium''. The prefix ''De'' signifies down or off and ''Pretium'' means price or value, collectively denoting a reduction in the monetary value of an asset over time.'),
    ('80000000-0007-4000-8000-000000000002'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 2, 'Depreciation is charged on __________ assets which are acquired by a business concern for permanent use in trading activity and not for resale.', 'Current', 'Fictitious', 'Fixed Tangible', 'Liquid', 'C', 'Easy', 'Business concerns purchase fixed tangible assets (such as Machinery, Building, Furniture, and Vehicles) for continuous operational use to generate revenue, rather than for immediate resale. Depreciation represents the gradual reduction in their book value.'),
    ('80000000-0007-4000-8000-000000000003'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 3, 'The Straight Line Method of providing depreciation is also popularly known as the __________ Method.', 'Diminishing Balance', 'Fixed Instalment', 'Annuity', 'Revaluation', 'B', 'Easy', 'Under the Straight Line Method, an equal and fixed amount of depreciation is written off every year throughout the life of the asset. Because the annual amount charged remains constant (fixed), it is widely termed the Fixed Instalment Method or Original Cost Method.'),
    ('80000000-0007-4000-8000-000000000004'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 4, 'Under the Straight Line Method, depreciation is calculated at a specific percentage on the __________ of the asset every year.', 'Written Down Value', 'Scrap Value', 'Original Cost', 'Market Price', 'C', 'Easy', 'A defining characteristic of the Straight Line Method is that the percentage rate of depreciation is consistently applied to the Original Cost (cost of acquisition plus incidental installation/freight charges) of the asset in every accounting year.'),
    ('80000000-0007-4000-8000-000000000005'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 5, 'Under the Fixed Instalment Method, the annual amount of depreciation charged to the Profit and Loss Account remains __________ every year.', 'Increasing gradually', 'Decreasing gradually', 'Same (Fixed)', 'Zero', 'C', 'Easy', 'Because the percentage rate of depreciation is calculated on the fixed Original Cost of the asset each period, the actual rupee quantum of annual depreciation charged to the Profit and Loss Account remains uniform and unchanged across all financial years.'),
    ('80000000-0007-4000-8000-000000000006'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 6, 'Depreciation Account is a __________ Account, and its annual balance is closed by transferring to the Profit and Loss Account at the end of each accounting year.', 'Personal', 'Real', 'Nominal', 'Representative Personal', 'C', 'Easy', 'Depreciation represents a business expense / loss arising from asset wear, tear, and passage of time. Under the golden rules of accounting, all expense and loss accounts are Nominal Accounts, which are debited when charged and closed by debiting Profit & Loss A/c.'),
    ('80000000-0007-4000-8000-000000000007'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 7, 'The Original Cost of a Machinery includes its purchasing price plus __________ incurred to put the asset into working operation.', 'Annual insurance premiums paid after two years', 'Incidental charges such as installation wages and freight', 'Daily fuel and electricity costs', 'Routine repair expenses incurred in subsequent years', 'B', 'Medium', 'As per Maharashtra State Board textbook rules, all capital expenses incurred up to the point the asset is installed and ready for initial operation (e.g. carriage, freight, transit insurance, import duty, and installation/fixation wages) are added to the purchase price to determine the total Original Cost.'),
    ('80000000-0007-4000-8000-000000000008'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 8, 'If the annual amount of depreciation charged under the Straight Line Method is plotted on a graph paper, the resulting depreciation curve is __________.', 'Sloping downward from left to right', 'Parallel to the X-axis', 'Parallel to the Y-axis', 'Sloping upward from left to right', 'B', 'Medium', 'In the comparison chart of Chapter 7, the textbook highlights that under the Straight Line Method, because the depreciation amount is constant each year, plotting the amount on the Y-axis against years on the X-axis yields a horizontal line parallel to the X-axis.'),
    ('80000000-0007-4000-8000-000000000009'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 9, 'A firm following the Straight Line Method purchased a Machinery for ₹ 1,00,000 on 1st October 2022. If the financial year ends on 31st March 2023 and depreciation is charged @ 10% p.a., the amount of depreciation for the first financial year will be __________.', '₹ 10,000', '₹ 5,000', '₹ 2,500', '₹ 7,500', 'B', 'Medium', E'At the time of calculating depreciation, the exact period for which the asset is used during the accounting year must be considered. From 1st Oct 2022 to 31st March 2023 is 6 months.\nFull Year Depreciation = ₹ 1,00,000 × 10% = ₹ 10,000 p.a.\nDepreciation for 6 Months = ₹ 10,000 × (6 / 12) = ₹ 5,000.'),
    ('80000000-0007-4000-8000-000000000010'::uuid, 'book-keeping-ch7-mcq', 'book-keeping', 'BK - Chapter 7: Depreciation (Only Straight Line Method) (MCQ Test)', 10, true, 10, 'M/s Rubina Traders purchased a machine for ₹ 45,000 and spent ₹ 5,000 on its installation. The estimated working life of the machine is 10 years and its estimated scrap value at the end of 10 years is ₹ 10,000. Under the Straight Line Method, the annual depreciation amount and rate of depreciation are __________ respectively.', '₹ 4,000 p.a. and 8% p.a.', '₹ 4,500 p.a. and 9% p.a.', '₹ 5,000 p.a. and 10% p.a.', '₹ 3,500 p.a. and 7% p.a.', 'A', 'Hard', E'1. Total Original Cost = ₹ 45,000 + ₹ 5,000 = ₹ 50,000.\n2. Annual Depreciation = (Original Cost - Scrap Value) / Life = (₹ 50,000 - ₹ 10,000) / 10 = ₹ 40,000 / 10 = ₹ 4,000 p.a.\n3. Rate of Depreciation = (Annual Depreciation / Original Cost) × 100 = (₹ 4,000 / ₹ 50,000) × 100 = 8% p.a.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- BOOK KEEPING Chapter 8: Rectification of Errors (book-keeping-ch8-mcq)
-- ----------------------------------------------------------------------------
insert into public.mcq_tests (
  id,
  subject_id,
  test_group_id,
  test_title,
  time_limit_minutes,
  is_active,
  question,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  difficulty,
  explanation,
  created_at
)
select
  v.id,
  v.subject_id,
  v.test_group_id,
  v.test_title,
  v.time_limit_minutes,
  v.is_active,
  v.question,
  v.option_a,
  v.option_b,
  v.option_c,
  v.option_d,
  v.correct_answer,
  v.difficulty,
  v.explanation,
  now() - interval '1 second'
from (
  values
    ('80000000-0008-4000-8000-000000000001'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'Rectification journal entries passed for two-sided errors are formally recorded in the __________.', 'Cash Book', 'Journal Proper', 'Purchase Day Book', 'Sales Day Book', 'B', 'Easy', 'In double-entry bookkeeping, transactions that cannot be recorded in specialized subsidiary books (like Cash Book or Purchase Book), such as rectifying journal entries for two-sided errors, are formally recorded in Journal Proper.'),
    ('80000000-0008-4000-8000-000000000002'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'An error which arises when a business transaction is totally left out to be recorded in the books of accounts is called an __________.', 'Error of Commission', 'Error of Principle', 'Error of Complete Omission', 'Compensating Error', 'C', 'Easy', 'An Error of Complete Omission occurs when a transaction is completely omitted from being entered in the books of prime entry. Neither debit nor credit effect is posted anywhere, so it does not disbalance the Trial Balance.'),
    ('80000000-0008-4000-8000-000000000003'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'Transactions recorded in the books of accounts by violating fundamental rules and accounting principles are known as __________.', 'Errors of Omission', 'Errors of Principle', 'Errors of Commission', 'Compensating Errors', 'B', 'Easy', 'Errors of Principle occur when transactions are recorded without following fundamental accounting rules, such as incorrectly classifying expenditure or receipts between Capital and Revenue items.'),
    ('80000000-0008-4000-8000-000000000004'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'When a Trial Balance does not tally due to one-sided errors, the difference in total is temporarily transferred to a newly opened __________ Account.', 'Capital', 'Trading', 'Suspense', 'Profit and Loss', 'C', 'Easy', 'Suspense Account is a temporary ledger account opened to balance the Trial Balance temporarily when total debits and credits do not match, pending the detection and rectification of one-sided errors.'),
    ('80000000-0008-4000-8000-000000000005'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'When two or more accounting mistakes are committed in such a way that the net effect of these errors on debits and credits is nil, they are called __________.', 'Errors of Principle', 'Errors of Commission', 'Compensating Errors', 'Errors of Omission', 'C', 'Easy', 'Compensating Errors occur when multiple mistakes are committed in such a manner that a wrong excess/short debit in one account is counterbalanced by a corresponding wrong excess/short credit in another account, making the net trial balance effect zero.'),
    ('80000000-0008-4000-8000-000000000006'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'Clerical errors committed due to wrong mathematical totaling, wrong posting, or wrong carry-forward of day books are classified as __________.', 'Errors of Commission', 'Errors of Principle', 'Errors of Complete Omission', 'Compensating Errors', 'A', 'Easy', 'Errors of Commission arise due to clerical mistakes in primary books, wrong totaling of subsidiary books (undercasting/overcasting), posting wrong amounts, or posting to the wrong side of an account.'),
    ('80000000-0008-4000-8000-000000000007'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'An Error of Principle committed while writing the books of accounts __________ the agreement of the Trial Balance.', 'Always affects', 'Does not affect', 'Completely disbalances', 'Partially affects', 'B', 'Medium', 'Errors of Principle do NOT affect the agreement of the Trial Balance because the correct numerical amount is posted on the correct side (Debit/Credit), even though it is placed in an incorrect account classification.'),
    ('80000000-0008-4000-8000-000000000008'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'Wages of ₹ 3,000 paid for the installation of a new Machinery were debited to the Wages Account instead of the Machinery Account. This mistake is an example of an __________.', 'Error of Partial Omission', 'Error of Commission', 'Error of Principle', 'Compensating Error', 'C', 'Medium', 'Installation wages paid to bring a new fixed asset into operational condition represent capital expenditure and must be debited to Machinery Account. Debiting it to Wages Account (revenue expense) treats a Capital item as a Revenue item, which is an Error of Principle.'),
    ('80000000-0008-4000-8000-000000000009'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'One-sided errors located after the preparation of the Trial Balance are rectified in the Journal Proper with the help of the __________ Account.', 'Cash', 'Suspense', 'Nominal', 'Capital', 'B', 'Medium', 'Before Trial Balance, one-sided errors are rectified by making direct notes/entries in the affected ledger account. However, once the Trial Balance has been prepared using a Suspense Account, all subsequent one-sided error rectifications must be passed via Journal Proper using the Suspense Account.'),
    ('80000000-0008-4000-8000-000000000010'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 'Sale of old office furniture for ₹ 3,500 was wrongly entered in the Sales Book. To rectify this two-sided error before preparing the Trial Balance, the correct rectifying entry in Journal Proper will be __________.', 'Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500', 'Furniture A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500', 'Cash A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500', 'Suspense A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500', 'A', 'Hard', E'1. Wrong Entry Passed: Cash/Debtor A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500.\n2. Correct Entry Required: Cash/Debtor A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500.\n3. Rectifying Entry: To cancel wrong credit to Sales A/c, debit Sales A/c for ₹ 3,500; and to give correct credit to Furniture A/c, credit Furniture A/c for ₹ 3,500.\nRectifying Entry: Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
where not exists (
  select 1
  from public.mcq_tests existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

insert into public.mcq_questions (
  id,
  test_group_id,
  subject_id,
  test_title,
  time_limit_minutes,
  is_active,
  question_order,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  difficulty,
  explanation,
  created_at
)
select
  v.id,
  v.test_group_id,
  v.subject_id,
  v.test_title,
  v.time_limit_minutes,
  v.is_active,
  v.question_order,
  v.question_text,
  v.option_a,
  v.option_b,
  v.option_c,
  v.option_d,
  v.correct_answer,
  v.difficulty,
  v.explanation,
  now() - interval '1 second'
from (
  values
    ('80000000-0008-4000-8000-000000000001'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 1, 'Rectification journal entries passed for two-sided errors are formally recorded in the __________.', 'Cash Book', 'Journal Proper', 'Purchase Day Book', 'Sales Day Book', 'B', 'Easy', 'In double-entry bookkeeping, transactions that cannot be recorded in specialized subsidiary books (like Cash Book or Purchase Book), such as rectifying journal entries for two-sided errors, are formally recorded in Journal Proper.'),
    ('80000000-0008-4000-8000-000000000002'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 2, 'An error which arises when a business transaction is totally left out to be recorded in the books of accounts is called an __________.', 'Error of Commission', 'Error of Principle', 'Error of Complete Omission', 'Compensating Error', 'C', 'Easy', 'An Error of Complete Omission occurs when a transaction is completely omitted from being entered in the books of prime entry. Neither debit nor credit effect is posted anywhere, so it does not disbalance the Trial Balance.'),
    ('80000000-0008-4000-8000-000000000003'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 3, 'Transactions recorded in the books of accounts by violating fundamental rules and accounting principles are known as __________.', 'Errors of Omission', 'Errors of Principle', 'Errors of Commission', 'Compensating Errors', 'B', 'Easy', 'Errors of Principle occur when transactions are recorded without following fundamental accounting rules, such as incorrectly classifying expenditure or receipts between Capital and Revenue items.'),
    ('80000000-0008-4000-8000-000000000004'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 4, 'When a Trial Balance does not tally due to one-sided errors, the difference in total is temporarily transferred to a newly opened __________ Account.', 'Capital', 'Trading', 'Suspense', 'Profit and Loss', 'C', 'Easy', 'Suspense Account is a temporary ledger account opened to balance the Trial Balance temporarily when total debits and credits do not match, pending the detection and rectification of one-sided errors.'),
    ('80000000-0008-4000-8000-000000000005'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 5, 'When two or more accounting mistakes are committed in such a way that the net effect of these errors on debits and credits is nil, they are called __________.', 'Errors of Principle', 'Errors of Commission', 'Compensating Errors', 'Errors of Omission', 'C', 'Easy', 'Compensating Errors occur when multiple mistakes are committed in such a manner that a wrong excess/short debit in one account is counterbalanced by a corresponding wrong excess/short credit in another account, making the net trial balance effect zero.'),
    ('80000000-0008-4000-8000-000000000006'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 6, 'Clerical errors committed due to wrong mathematical totaling, wrong posting, or wrong carry-forward of day books are classified as __________.', 'Errors of Commission', 'Errors of Principle', 'Errors of Complete Omission', 'Compensating Errors', 'A', 'Easy', 'Errors of Commission arise due to clerical mistakes in primary books, wrong totaling of subsidiary books (undercasting/overcasting), posting wrong amounts, or posting to the wrong side of an account.'),
    ('80000000-0008-4000-8000-000000000007'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 7, 'An Error of Principle committed while writing the books of accounts __________ the agreement of the Trial Balance.', 'Always affects', 'Does not affect', 'Completely disbalances', 'Partially affects', 'B', 'Medium', 'Errors of Principle do NOT affect the agreement of the Trial Balance because the correct numerical amount is posted on the correct side (Debit/Credit), even though it is placed in an incorrect account classification.'),
    ('80000000-0008-4000-8000-000000000008'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 8, 'Wages of ₹ 3,000 paid for the installation of a new Machinery were debited to the Wages Account instead of the Machinery Account. This mistake is an example of an __________.', 'Error of Partial Omission', 'Error of Commission', 'Error of Principle', 'Compensating Error', 'C', 'Medium', 'Installation wages paid to bring a new fixed asset into operational condition represent capital expenditure and must be debited to Machinery Account. Debiting it to Wages Account (revenue expense) treats a Capital item as a Revenue item, which is an Error of Principle.'),
    ('80000000-0008-4000-8000-000000000009'::uuid, 'book-keeping-ch8-mcq', 'book-keeping', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 9, 'One-sided errors located after the preparation of the Trial Balance are rectified in the Journal Proper with the help of the __________ Account.', 'Cash', 'Suspense', 'Nominal', 'Capital', 'B', 'Medium', 'Before Trial Balance, one-sided errors are rectified by making direct notes/entries in the affected ledger account. However, once the Trial Balance has been prepared using a Suspense Account, all subsequent one-sided error rectifications must be passed via Journal Proper using the Suspense Account.'),
    ('80000000-0008-4000-8000-000000000010'::uuid, 'book-keeping', 'book-keeping-ch8-mcq', 'BK - Chapter 8: Rectification of Errors (MCQ Test)', 10, true, 10, 'Sale of old office furniture for ₹ 3,500 was wrongly entered in the Sales Book. To rectify this two-sided error before preparing the Trial Balance, the correct rectifying entry in Journal Proper will be __________.', 'Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500', 'Furniture A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500', 'Cash A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500', 'Suspense A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500', 'A', 'Hard', E'1. Wrong Entry Passed: Cash/Debtor A/c Dr. ₹ 3,500 To Sales A/c ₹ 3,500.\n2. Correct Entry Required: Cash/Debtor A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500.\n3. Rectifying Entry: To cancel wrong credit to Sales A/c, debit Sales A/c for ₹ 3,500; and to give correct credit to Furniture A/c, credit Furniture A/c for ₹ 3,500.\nRectifying Entry: Sales A/c Dr. ₹ 3,500 To Furniture A/c ₹ 3,500')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
