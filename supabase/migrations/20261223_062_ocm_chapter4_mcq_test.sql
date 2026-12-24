-- Migration 062: Add OCM Chapter 4: Forms of Business Organisation - 1 Online MCQ Test (15 Questions)
-- Subject: OCM ('ocm') | Std. XI (FYJC)
-- Settings: 15 Questions | 15 Marks | 15 Minutes | No Negative Marking | 1 Attempt Only
-- Safe & Idempotent: Strictly ADDS ocm-ch4-mcq without modifying or deleting any existing tests or results.
-- Does NOT modify Economics, Book Keeping, Secretarial Practice, or OCM Chapters 5-8.

begin;

alter table if exists public.mcq_tests
  add column if not exists difficulty text not null default 'Medium';

alter table if exists public.mcq_questions
  add column if not exists difficulty text not null default 'Medium';

-- ----------------------------------------------------------------------------
-- OCM Chapter 4: Forms of Business Organisation - 1 (ocm-ch4-mcq)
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
  now() - interval '15 seconds' + (v.seq * interval '1 millisecond')
from (
  values
    (1, '50000000-0004-4000-8000-000000000001'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'According to Prof. J. Hansen, a sole proprietorship is a type of business unit where one person is solely responsible for providing capital, for bearing the risk of the enterprise, and for the risk of ___.', 'management', 'ownership', 'distribution', 'registration', 'B', 'Medium', 'Prof. J. Hansen defines a sole proprietorship as a business unit where one person is solely responsible for providing capital, bearing the risk of the enterprise, and bearing the risk of ownership.'),
    (2, '50000000-0004-4000-8000-000000000002'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'Under the ___ school of Hindu law, popular throughout India except Assam, Bengal, and parts of Odisha, a son gets equal rights along with his father in ancestral property by birth.', 'Mitakshara', 'Dayabhaga', 'Succession', 'Coparcenary', 'A', 'Medium', 'Under the Mitakshara school of Hindu law, only male family members inherit ancestral property and a son gets equal rights along with his father by birth. In contrast, Dayabhaga applies in Assam, Bengal, and parts of Odisha where both male and female members can be coparceners.'),
    (3, '50000000-0004-4000-8000-000000000003'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'A partner who contributes capital and shares in profits and losses of the business, but does not take part in the day-to-day working of the partnership firm, is known as a ___ partner.', 'Nominal', 'Secret', 'Active', 'Dormant', 'D', 'Medium', 'A dormant (or sleeping) partner contributes capital and shares profits and losses, but does not actively participate in the conduct or management of the business.'),
    (4, '50000000-0004-4000-8000-000000000004'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'The management of a co-operative society is governed by democracy, where every shareholder member has voting rights based on the rule of ''___'', regardless of the number of shares held.', 'One Share One Vote', 'One Family One Vote', 'One Member One Vote', 'One Capital One Vote', 'C', 'Medium', 'Co-operative societies operate strictly on democratic principles where voting power is equal for all members on the basis of ''One Member One Vote'', regardless of their capital contribution or number of shares held.'),
    (5, '50000000-0004-4000-8000-000000000005'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'As per the Companies Act 2013, a Private Limited Company must have a minimum of ___ members and its maximum number of members is limited to 200.', '2', '7', '10', '50', 'A', 'Medium', 'According to the Companies Act 2013, a private limited company requires a minimum of 2 members and restricts its maximum membership count to 200 members.'),
    (6, '50000000-0004-4000-8000-000000000006'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'In a Sole Trading Concern, the sole trader has unlimited liability, which implies that the law makes no distinction between personal property and ___ property of the sole trader.', 'joint', 'ancestral', 'public', 'personal', 'D', 'Medium', 'Unlimited liability means that business property and personal property of the sole trader are treated as one and the same. If business assets are insufficient to settle liabilities, the sole trader''s personal property can be attached to pay off business debts.'),
    (7, '50000000-0004-4000-8000-000000000007'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'In India, registration of a partnership firm is optional under the Indian Partnership Act, 1932, except in the state of ___, where registration is compulsory.', 'Gujarat', 'Maharashtra', 'West Bengal', 'Tamil Nadu', 'B', 'Medium', 'Registration of a partnership firm is not mandatory across India under the Indian Partnership Act 1932, but it has been made compulsory specifically in the state of Maharashtra.'),
    (8, '50000000-0004-4000-8000-000000000008'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'In a Joint Hindu Family Business, the senior-most family member who manages and controls the business is called ''Karta'', while all other family members who acquire joint ownership by birth are called ___.', 'Proprietors', 'Directors', 'Coparceners', 'Trustees', 'C', 'Medium', 'The senior-most member who manages the Joint Hindu Family business is known as Karta, while the remaining members of the family who get membership rights by birth are called coparceners.'),
    (9, '50000000-0004-4000-8000-000000000009'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'A Consumer Co-operative Society protects consumers from exploitation and distributes its net profits among its members in the ratio of ___ made by them during the year.', 'purchases', 'shares held', 'capital contributed', 'votes cast', 'A', 'Medium', 'Consumer co-operative societies distribute their net profits among members based on the proportion or ratio of purchases made by each member during the financial year.'),
    (10, '50000000-0004-4000-8000-000000000010'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'A Joint Stock Company enjoys perpetual succession because it has a separate legal entity, meaning the death, insolvency, or insanity of any member does not affect its ___.', 'registration fee', 'statutory meeting', 'minimum capital', 'existence', 'D', 'Medium', 'Perpetual succession means that a joint stock company has an independent legal existence separate from its owners. Consequently, changes in membership due to death, retirement, or insolvency do not affect the continuous existence of the company.'),
    (11, '50000000-0004-4000-8000-000000000011'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'A partner whose membership in the partnership firm is kept unknown to the general public, but who contributes capital, shares profits, and bears unlimited liability, is known as a ___ partner.', 'Nominal', 'Quasi', 'Secret', 'Sub-partner', 'C', 'Hard', 'A secret partner is one whose association with the firm is not disclosed to the public. However, like active partners, a secret partner contributes capital, shares in profits and losses, and bears unlimited liability for the debts of the firm.'),
    (12, '50000000-0004-4000-8000-000000000012'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'Under Producer''s Co-operatives, the specific type of society that undertakes to supply raw materials, tools, and machinery to member artisans while allowing them to work independently is called an ___ Co-operative.', 'Industrial Service', 'Agricultural Processing', 'Consumers Service', 'Industrial Manufacturing', 'A', 'Hard', 'Industrial Service Co-operatives are a category of Producer''s Co-operatives in which the society supplies raw materials, equipment, and machinery to member artisans who produce goods independently and market their output through the society.'),
    (13, '50000000-0004-4000-8000-000000000013'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'A Public Limited Company can start its actual business activities only after getting the Certificate of Commencement of Business, whereas a Private Limited Company can start business immediately after receiving the ___.', 'Statement in Lieu of Prospectus', 'Certificate of Incorporation', 'Articles of Association', 'Statutory Clearance Certificate', 'B', 'Hard', 'A private company is authorized to commence its business activities immediately upon obtaining its Certificate of Incorporation, whereas a public limited company must complete additional statutory formalities and obtain a Certificate of Commencement of Business.'),
    (14, '50000000-0004-4000-8000-000000000014'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'The Indian Partnership Act limits the maximum number of partners in a partnership firm to ___, restricting its capital-raising and expansion capacity compared to a Joint Stock Company.', '20', '100', '200', '50', 'D', 'Hard', 'According to statutory provisions under company/partnership regulations, a partnership firm cannot exceed the maximum prescribed limit of 50 partners, which restricts its capital contribution and growth.'),
    (15, '50000000-0004-4000-8000-000000000015'::uuid, 'ocm', 'ocm-ch4-mcq', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 'In a Joint Stock Company, decision-making can be delayed because statutory procedures require that the notice of a shareholders'' meeting, along with the agenda and proxy forms, must be sent a minimum of ___ days prior to the meeting.', '7', '14', '21', '30', 'C', 'Hard', 'Company law regulations specify that a minimum notice of 21 days must be served to all shareholders before conducting a meeting, which contributes to procedural delays in decision-making.')
) as v(seq, id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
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
  now() - interval '15 seconds' + (v.question_order * interval '1 millisecond')
from (
  values
    ('50000000-0004-4000-8000-000000000001'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 1, 'According to Prof. J. Hansen, a sole proprietorship is a type of business unit where one person is solely responsible for providing capital, for bearing the risk of the enterprise, and for the risk of ___.', 'management', 'ownership', 'distribution', 'registration', 'B', 'Medium', 'Prof. J. Hansen defines a sole proprietorship as a business unit where one person is solely responsible for providing capital, bearing the risk of the enterprise, and bearing the risk of ownership.'),
    ('50000000-0004-4000-8000-000000000002'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 2, 'Under the ___ school of Hindu law, popular throughout India except Assam, Bengal, and parts of Odisha, a son gets equal rights along with his father in ancestral property by birth.', 'Mitakshara', 'Dayabhaga', 'Succession', 'Coparcenary', 'A', 'Medium', 'Under the Mitakshara school of Hindu law, only male family members inherit ancestral property and a son gets equal rights along with his father by birth. In contrast, Dayabhaga applies in Assam, Bengal, and parts of Odisha where both male and female members can be coparceners.'),
    ('50000000-0004-4000-8000-000000000003'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 3, 'A partner who contributes capital and shares in profits and losses of the business, but does not take part in the day-to-day working of the partnership firm, is known as a ___ partner.', 'Nominal', 'Secret', 'Active', 'Dormant', 'D', 'Medium', 'A dormant (or sleeping) partner contributes capital and shares profits and losses, but does not actively participate in the conduct or management of the business.'),
    ('50000000-0004-4000-8000-000000000004'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 4, 'The management of a co-operative society is governed by democracy, where every shareholder member has voting rights based on the rule of ''___'', regardless of the number of shares held.', 'One Share One Vote', 'One Family One Vote', 'One Member One Vote', 'One Capital One Vote', 'C', 'Medium', 'Co-operative societies operate strictly on democratic principles where voting power is equal for all members on the basis of ''One Member One Vote'', regardless of their capital contribution or number of shares held.'),
    ('50000000-0004-4000-8000-000000000005'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 5, 'As per the Companies Act 2013, a Private Limited Company must have a minimum of ___ members and its maximum number of members is limited to 200.', '2', '7', '10', '50', 'A', 'Medium', 'According to the Companies Act 2013, a private limited company requires a minimum of 2 members and restricts its maximum membership count to 200 members.'),
    ('50000000-0004-4000-8000-000000000006'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 6, 'In a Sole Trading Concern, the sole trader has unlimited liability, which implies that the law makes no distinction between personal property and ___ property of the sole trader.', 'joint', 'ancestral', 'public', 'personal', 'D', 'Medium', 'Unlimited liability means that business property and personal property of the sole trader are treated as one and the same. If business assets are insufficient to settle liabilities, the sole trader''s personal property can be attached to pay off business debts.'),
    ('50000000-0004-4000-8000-000000000007'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 7, 'In India, registration of a partnership firm is optional under the Indian Partnership Act, 1932, except in the state of ___, where registration is compulsory.', 'Gujarat', 'Maharashtra', 'West Bengal', 'Tamil Nadu', 'B', 'Medium', 'Registration of a partnership firm is not mandatory across India under the Indian Partnership Act 1932, but it has been made compulsory specifically in the state of Maharashtra.'),
    ('50000000-0004-4000-8000-000000000008'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 8, 'In a Joint Hindu Family Business, the senior-most family member who manages and controls the business is called ''Karta'', while all other family members who acquire joint ownership by birth are called ___.', 'Proprietors', 'Directors', 'Coparceners', 'Trustees', 'C', 'Medium', 'The senior-most member who manages the Joint Hindu Family business is known as Karta, while the remaining members of the family who get membership rights by birth are called coparceners.'),
    ('50000000-0004-4000-8000-000000000009'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 9, 'A Consumer Co-operative Society protects consumers from exploitation and distributes its net profits among its members in the ratio of ___ made by them during the year.', 'purchases', 'shares held', 'capital contributed', 'votes cast', 'A', 'Medium', 'Consumer co-operative societies distribute their net profits among members based on the proportion or ratio of purchases made by each member during the financial year.'),
    ('50000000-0004-4000-8000-000000000010'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 10, 'A Joint Stock Company enjoys perpetual succession because it has a separate legal entity, meaning the death, insolvency, or insanity of any member does not affect its ___.', 'registration fee', 'statutory meeting', 'minimum capital', 'existence', 'D', 'Medium', 'Perpetual succession means that a joint stock company has an independent legal existence separate from its owners. Consequently, changes in membership due to death, retirement, or insolvency do not affect the continuous existence of the company.'),
    ('50000000-0004-4000-8000-000000000011'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 11, 'A partner whose membership in the partnership firm is kept unknown to the general public, but who contributes capital, shares profits, and bears unlimited liability, is known as a ___ partner.', 'Nominal', 'Quasi', 'Secret', 'Sub-partner', 'C', 'Hard', 'A secret partner is one whose association with the firm is not disclosed to the public. However, like active partners, a secret partner contributes capital, shares in profits and losses, and bears unlimited liability for the debts of the firm.'),
    ('50000000-0004-4000-8000-000000000012'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 12, 'Under Producer''s Co-operatives, the specific type of society that undertakes to supply raw materials, tools, and machinery to member artisans while allowing them to work independently is called an ___ Co-operative.', 'Industrial Service', 'Agricultural Processing', 'Consumers Service', 'Industrial Manufacturing', 'A', 'Hard', 'Industrial Service Co-operatives are a category of Producer''s Co-operatives in which the society supplies raw materials, equipment, and machinery to member artisans who produce goods independently and market their output through the society.'),
    ('50000000-0004-4000-8000-000000000013'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 13, 'A Public Limited Company can start its actual business activities only after getting the Certificate of Commencement of Business, whereas a Private Limited Company can start business immediately after receiving the ___.', 'Statement in Lieu of Prospectus', 'Certificate of Incorporation', 'Articles of Association', 'Statutory Clearance Certificate', 'B', 'Hard', 'A private company is authorized to commence its business activities immediately upon obtaining its Certificate of Incorporation, whereas a public limited company must complete additional statutory formalities and obtain a Certificate of Commencement of Business.'),
    ('50000000-0004-4000-8000-000000000014'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 14, 'The Indian Partnership Act limits the maximum number of partners in a partnership firm to ___, restricting its capital-raising and expansion capacity compared to a Joint Stock Company.', '20', '100', '200', '50', 'D', 'Hard', 'According to statutory provisions under company/partnership regulations, a partnership firm cannot exceed the maximum prescribed limit of 50 partners, which restricts its capital contribution and growth.'),
    ('50000000-0004-4000-8000-000000000015'::uuid, 'ocm-ch4-mcq', 'ocm', 'OCM - Chapter 4: Forms of Business Organisation - 1 (MCQ Test)', 15, true, 15, 'In a Joint Stock Company, decision-making can be delayed because statutory procedures require that the notice of a shareholders'' meeting, along with the agenda and proxy forms, must be sent a minimum of ___ days prior to the meeting.', '7', '14', '21', '30', 'C', 'Hard', 'Company law regulations specify that a minimum notice of 21 days must be served to all shareholders before conducting a meeting, which contributes to procedural delays in decision-making.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

commit;
