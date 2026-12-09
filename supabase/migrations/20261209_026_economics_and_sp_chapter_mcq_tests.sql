-- Phase 26 Migration: Add Economics (Chapters 6-10) & Secretarial Practice (Chapters 7-12) Chapter-wise MCQ Tests
-- Subjects: Economics ('economics', 5 Chapters / 50 MCQs) & Secretarial Practice ('sp', 6 Chapters / 60 MCQs) | Std. XI (FYJC)
-- Settings: 10 Questions per Chapter | 10 Marks | 10 Minutes | No Negative Marking | 1 Attempt Only
-- Safe & Idempotent: Strictly ADDS missing tests without modifying or deleting any existing tests or results.

begin;

-- ----------------------------------------------------------------------------
-- ECONOMICS Chapter 6: Population in India (economics-ch6-mcq)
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
  v.explanation,
  now() - interval '10 seconds'
from (
  values
    ('60000000-0006-4000-8000-000000000001'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'India accounts for 17.5% of the world''s population while occupying only 2.4% of the world''s land area. Which demographic concept in Chapter 6 describes a situation where population growth exceeds the availability of natural resources?', 'Underpopulation', 'Overpopulation', 'Optimum population', 'Zero survival growth', 'B', 'According to Chapter 6 (Textbook p. 39, "You should know"), overpopulation occurs when population growth exceeds the availability of natural resources in a country. In contrast, underpopulation means natural resources exceed population growth, while optimum population reflects a balance between the two. India''s 17.5% global population share on 2.4% land area creates intense pressure on land, agriculture, and basic amenities.'),
    ('60000000-0006-4000-8000-000000000002'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'In Thomas Robert Malthus''s theory of population growth, why does a persistent imbalance arise between human population and food supply if left unchecked?', 'Population grows in arithmetic progression while food supply grows in geometric progression', 'Population grows in geometric progression while food supply grows in arithmetic progression', 'Both birth rate and death rate decline simultaneously from the earliest stage', 'Preventive checks automatically wipe out excess population through natural calamities', 'B', 'In his 1798 work "An Essay on the Principle of Population" (modified in 1803, Textbook p. 37), Malthus explained that population increases in geometric progression (2, 4, 8, 16, 32...) while food supply increases slowly in arithmetic progression (1, 2, 3, 4, 5...). Because population multiplies far faster than food production, an imbalance emerges. Malthus held that preventive checks like late marriage and moral restraint are more dependable than positive checks.'),
    ('60000000-0006-4000-8000-000000000003'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'How does the prevalence of the joint family system act as a cause of high birth rate in India according to Chapter 6?', 'It legally lowers the minimum age of marriage below 18 years', 'It removes individual financial responsibility for bringing up each child', 'It restricts access to mid-day meals and primary schools in villages', 'It forces rural households to migrate permanently to cities', 'B', 'Chapter 6 (Textbook p. 39) identifies the joint family system as one of the eight major causes of India''s high birth rate. In a joint family, expenses and childcare are pooled across the household rather than borne by individual parents alone. Because there is no direct individual financial responsibility, parents feel less economic pressure to limit family size.'),
    ('60000000-0006-4000-8000-000000000004'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'Suppose a country has a very large proportion of young working-age individuals (15-59 years) relative to dependents, enabling rapid expansion in manufacturing, IT services, and domestic demand. Which advantage highlighted in Chapter 6 is this economy experiencing?', 'Son meta-preference', 'Demographic dividend', 'First stage of demographic transition', 'Positive Malthusian check', 'B', 'As explained in Chapter 6 ("You should know", Textbook p. 41), demographic dividend occurs when the proportion of working people in the total population is high. This represents a high potential of human resources capable of boosting productivity, savings, and economic growth when supported by health and education. India enjoys demographic dividend as one of its major competitive advantages.'),
    ('60000000-0006-4000-8000-000000000005'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'A state government expands rural maternity hospitals, trains skilled birth attendants, and provides safe institutional deliveries across districts. Which specific demographic measure discussed in Chapter 6 declines directly as a result of these healthcare improvements?', 'Maternal Mortality Rate (MMR)', 'Net Sown Agricultural Area', 'Legal age of marriage for males', 'Literacy gender gap', 'A', 'Chapter 6 (Textbook p. 39 & Glossary p. 74) defines Maternal Mortality Rate (MMR) as the ratio of maternal deaths per 1,00,000 live births during a given period. Expansion of medical and health facilities directly reduces deaths of women during maternity, bringing down the death rate. National Population Policy (NPP) 2000 aims to bring MMR below 100 per 1,00,000 live births.'),
    ('60000000-0006-4000-8000-000000000006'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'Which official authority in India compiles and publishes population statistics obtained through the decennial Census Survey?', 'National Sample Survey Organization (NSSO)', 'Office of the Registrar General and Census Commissioner of India', 'National Disaster Management Authority (NDMA)', 'Reserve Bank of India (RBI)', 'B', 'According to Chapter 6 (Textbook p. 36), India''s population is measured once every ten years through a nationwide census survey. All population statistics regarding size, growth rate, and demographic composition are compiled and published by the Office of the Registrar General and Census Commissioner of India. In 2011, India''s recorded population stood at 121.02 crores.'),
    ('60000000-0006-4000-8000-000000000007'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'According to Table 6.1 and the trends analysed in Chapter 6, during which three-decade period did India experience "Population Explosion" with an average annual growth rate exceeding 2%?', '1911-1941', '1931-1961', '1971-2001', '2001-2011', 'C', 'Table 6.1 and Trend 5 in Chapter 6 (Textbook pp. 36-37) show that between 1971 and 2001, India experienced "population explosion" because the average annual growth rate stayed above 2% across those three decades (2.2% in 1971 and 1981, and 2.1% in 1991). Thereafter, growth slowed down from 1.9% in 2001 to 1.4% in 2011.'),
    ('60000000-0006-4000-8000-000000000008'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'Consider the following two statements based on Chapter 6:
Statement 1: According to Malthus, preventive checks such as late marriage and moral restraint are more dependable than positive checks for correcting population imbalance.
Statement 2: India''s Family Planning Programme launched in 1952 was renamed the Family Welfare Programme in the year 2000.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct: Chapter 6 (Textbook p. 37) explicitly notes that out of preventive and positive checks, Malthus considered preventive checks more dependable. Statement 2 is incorrect because the Family Planning Programme (1952) was renamed as the Family Welfare Programme in 1979 (Textbook p. 40), whereas the National Population Policy (NPP) was introduced later in 2000.'),
    ('60000000-0006-4000-8000-000000000009'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'Using the 2011 figures in Table 6.2 of Chapter 6 (Birth Rate = 20.97 per 1,000 and Death Rate = 7.48 per 1,000), what was India''s Survival Rate in 2011?', '13.49 per thousand', '14.60 per thousand', '28.45 per thousand', '11.49 per thousand', 'A', 'Chapter 6 (Textbook p. 37) defines Survival Rate as the difference between Birth Rate and Death Rate (Survival Rate = Birth rate - Death rate), which reveals the actual rate of population growth. From Table 6.2 (p. 38), India''s Birth Rate in 2011 was 20.97 and Death Rate was 7.48. Subtracting 7.48 from 20.97 yields 13.49 per thousand.'),
    ('60000000-0006-4000-8000-000000000010'::uuid, 'economics', 'economics-ch6-mcq', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 'Which set of benchmarks accurately represents the targets of India''s National Population Policy (NPP), 2000 regarding Infant Mortality Rate (IMR), Maternal Mortality Rate (MMR), and population stabilisation?', 'IMR below 47/1,000; MMR below 146/1,00,000; stable population by 2030', 'IMR below 30/1,000; MMR below 100/1,00,000; stable population by 2045', 'IMR below 64/1,000; MMR below 180/1,00,000; stable population by 2050', 'IMR below 20/1,000; MMR below 50/1,00,000; stable population by 2035', 'B', 'Chapter 6 (Textbook p. 41) lists the seven core features of the National Population Policy (NPP) 2000. It targets reducing IMR below 30 per 1,000 live births, bringing MMR below 100 per 1,00,000 live births, achieving universal child immunization, providing free compulsory schooling up to age 14, delaying girls'' marriage (not earlier than 18 and preferably after 20), and stabilizing population by 2045.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '10 seconds'
from (
  values
    ('60000000-0006-4000-8000-000000000001'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 1, 'India accounts for 17.5% of the world''s population while occupying only 2.4% of the world''s land area. Which demographic concept in Chapter 6 describes a situation where population growth exceeds the availability of natural resources?', 'Underpopulation', 'Overpopulation', 'Optimum population', 'Zero survival growth', 'B', 'According to Chapter 6 (Textbook p. 39, "You should know"), overpopulation occurs when population growth exceeds the availability of natural resources in a country. In contrast, underpopulation means natural resources exceed population growth, while optimum population reflects a balance between the two. India''s 17.5% global population share on 2.4% land area creates intense pressure on land, agriculture, and basic amenities.'),
    ('60000000-0006-4000-8000-000000000002'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 2, 'In Thomas Robert Malthus''s theory of population growth, why does a persistent imbalance arise between human population and food supply if left unchecked?', 'Population grows in arithmetic progression while food supply grows in geometric progression', 'Population grows in geometric progression while food supply grows in arithmetic progression', 'Both birth rate and death rate decline simultaneously from the earliest stage', 'Preventive checks automatically wipe out excess population through natural calamities', 'B', 'In his 1798 work "An Essay on the Principle of Population" (modified in 1803, Textbook p. 37), Malthus explained that population increases in geometric progression (2, 4, 8, 16, 32...) while food supply increases slowly in arithmetic progression (1, 2, 3, 4, 5...). Because population multiplies far faster than food production, an imbalance emerges. Malthus held that preventive checks like late marriage and moral restraint are more dependable than positive checks.'),
    ('60000000-0006-4000-8000-000000000003'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 3, 'How does the prevalence of the joint family system act as a cause of high birth rate in India according to Chapter 6?', 'It legally lowers the minimum age of marriage below 18 years', 'It removes individual financial responsibility for bringing up each child', 'It restricts access to mid-day meals and primary schools in villages', 'It forces rural households to migrate permanently to cities', 'B', 'Chapter 6 (Textbook p. 39) identifies the joint family system as one of the eight major causes of India''s high birth rate. In a joint family, expenses and childcare are pooled across the household rather than borne by individual parents alone. Because there is no direct individual financial responsibility, parents feel less economic pressure to limit family size.'),
    ('60000000-0006-4000-8000-000000000004'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 4, 'Suppose a country has a very large proportion of young working-age individuals (15-59 years) relative to dependents, enabling rapid expansion in manufacturing, IT services, and domestic demand. Which advantage highlighted in Chapter 6 is this economy experiencing?', 'Son meta-preference', 'Demographic dividend', 'First stage of demographic transition', 'Positive Malthusian check', 'B', 'As explained in Chapter 6 ("You should know", Textbook p. 41), demographic dividend occurs when the proportion of working people in the total population is high. This represents a high potential of human resources capable of boosting productivity, savings, and economic growth when supported by health and education. India enjoys demographic dividend as one of its major competitive advantages.'),
    ('60000000-0006-4000-8000-000000000005'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 5, 'A state government expands rural maternity hospitals, trains skilled birth attendants, and provides safe institutional deliveries across districts. Which specific demographic measure discussed in Chapter 6 declines directly as a result of these healthcare improvements?', 'Maternal Mortality Rate (MMR)', 'Net Sown Agricultural Area', 'Legal age of marriage for males', 'Literacy gender gap', 'A', 'Chapter 6 (Textbook p. 39 & Glossary p. 74) defines Maternal Mortality Rate (MMR) as the ratio of maternal deaths per 1,00,000 live births during a given period. Expansion of medical and health facilities directly reduces deaths of women during maternity, bringing down the death rate. National Population Policy (NPP) 2000 aims to bring MMR below 100 per 1,00,000 live births.'),
    ('60000000-0006-4000-8000-000000000006'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 6, 'Which official authority in India compiles and publishes population statistics obtained through the decennial Census Survey?', 'National Sample Survey Organization (NSSO)', 'Office of the Registrar General and Census Commissioner of India', 'National Disaster Management Authority (NDMA)', 'Reserve Bank of India (RBI)', 'B', 'According to Chapter 6 (Textbook p. 36), India''s population is measured once every ten years through a nationwide census survey. All population statistics regarding size, growth rate, and demographic composition are compiled and published by the Office of the Registrar General and Census Commissioner of India. In 2011, India''s recorded population stood at 121.02 crores.'),
    ('60000000-0006-4000-8000-000000000007'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 7, 'According to Table 6.1 and the trends analysed in Chapter 6, during which three-decade period did India experience "Population Explosion" with an average annual growth rate exceeding 2%?', '1911-1941', '1931-1961', '1971-2001', '2001-2011', 'C', 'Table 6.1 and Trend 5 in Chapter 6 (Textbook pp. 36-37) show that between 1971 and 2001, India experienced "population explosion" because the average annual growth rate stayed above 2% across those three decades (2.2% in 1971 and 1981, and 2.1% in 1991). Thereafter, growth slowed down from 1.9% in 2001 to 1.4% in 2011.'),
    ('60000000-0006-4000-8000-000000000008'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 8, 'Consider the following two statements based on Chapter 6:
Statement 1: According to Malthus, preventive checks such as late marriage and moral restraint are more dependable than positive checks for correcting population imbalance.
Statement 2: India''s Family Planning Programme launched in 1952 was renamed the Family Welfare Programme in the year 2000.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct: Chapter 6 (Textbook p. 37) explicitly notes that out of preventive and positive checks, Malthus considered preventive checks more dependable. Statement 2 is incorrect because the Family Planning Programme (1952) was renamed as the Family Welfare Programme in 1979 (Textbook p. 40), whereas the National Population Policy (NPP) was introduced later in 2000.'),
    ('60000000-0006-4000-8000-000000000009'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 9, 'Using the 2011 figures in Table 6.2 of Chapter 6 (Birth Rate = 20.97 per 1,000 and Death Rate = 7.48 per 1,000), what was India''s Survival Rate in 2011?', '13.49 per thousand', '14.60 per thousand', '28.45 per thousand', '11.49 per thousand', 'A', 'Chapter 6 (Textbook p. 37) defines Survival Rate as the difference between Birth Rate and Death Rate (Survival Rate = Birth rate - Death rate), which reveals the actual rate of population growth. From Table 6.2 (p. 38), India''s Birth Rate in 2011 was 20.97 and Death Rate was 7.48. Subtracting 7.48 from 20.97 yields 13.49 per thousand.'),
    ('60000000-0006-4000-8000-000000000010'::uuid, 'economics-ch6-mcq', 'economics', 'Economics - Chapter 6: Population in India (MCQ Test)', 10, true, 10, 'Which set of benchmarks accurately represents the targets of India''s National Population Policy (NPP), 2000 regarding Infant Mortality Rate (IMR), Maternal Mortality Rate (MMR), and population stabilisation?', 'IMR below 47/1,000; MMR below 146/1,00,000; stable population by 2030', 'IMR below 30/1,000; MMR below 100/1,00,000; stable population by 2045', 'IMR below 64/1,000; MMR below 180/1,00,000; stable population by 2050', 'IMR below 20/1,000; MMR below 50/1,00,000; stable population by 2035', 'B', 'Chapter 6 (Textbook p. 41) lists the seven core features of the National Population Policy (NPP) 2000. It targets reducing IMR below 30 per 1,000 live births, bringing MMR below 100 per 1,00,000 live births, achieving universal child immunization, providing free compulsory schooling up to age 14, delaying girls'' marriage (not earlier than 18 and preferably after 20), and stabilizing population by 2045.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- ECONOMICS Chapter 7: Unemployment in India (economics-ch7-mcq)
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
  v.explanation,
  now() - interval '20 seconds'
from (
  values
    ('60000000-0007-4000-8000-000000000001'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'In Economics, unemployment is not merely being idle; it must be studied with respect to which four specific aspects mentioned in Chapter 7?', 'Literacy level, family size, asset ownership, and inflation', 'Nature, working age group, demand for and supply of labour, and prevailing wage rate', 'Birth rate, death rate, migration speed, and bank deposits', 'Export tariffs, foreign investment, calorie intake, and ration cards', 'B', 'Under "Meaning of Unemployment" in Chapter 7 (Textbook p. 43), Economics studies unemployment specifically with respect to (a) nature of work, (b) working age group (15 to 59 years), (c) demand for and supply of labour, and (d) prevailing wage rate. Only people in the working age group who are able and willing to work at the prevailing wage yet find no job are counted as unemployed.'),
    ('60000000-0007-4000-8000-000000000002'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'How does Chapter 7 distinguish "Voluntary Unemployment" from "Involuntary Unemployment"?', 'Voluntary unemployment occurs in villages, whereas involuntary unemployment occurs only in cities', 'Voluntary unemployment is when a fit person chooses not to work, whereas involuntary unemployment occurs when willing workers find no jobs due to excess labour supply', 'Voluntary unemployment lasts 5-7 months a year, whereas involuntary unemployment lasts 100 days', 'Voluntary unemployment means zero marginal productivity, whereas involuntary unemployment means working 273 days', 'B', 'As stated in Chapter 7 ("You should know", Textbook p. 44), involuntary unemployment refers to a situation in which people are willing to work at the prevailing wage, but no work exists because labour supply exceeds labour demand. Voluntary unemployment is a form of self-unemployment where a person is physically fit to work yet unwilling to work.'),
    ('60000000-0007-4000-8000-000000000003'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'Why is "Structural Unemployment" described in Chapter 7 as a long-term phenomenon rather than a short-term disruption?', 'It is triggered only by brief electricity blackouts or machinery repairs', 'It occurs only during winter slack months in sugar factories', 'It arises from drastic shifts in the economic structure causing a mismatch between workers'' skills and available jobs', 'It depends solely on workers temporarily waiting for higher salaries', 'C', 'Chapter 7 (Textbook p. 45) explains that structural unemployment arises from drastic changes in a country''s economic structure caused by policy shifts, capital shortages, or regional relocation of industries. Because workers'' existing skills no longer match newly available jobs (such as horse-cart operators vs auto-rickshaws or manual typists vs computer operators), it persists over the long term.'),
    ('60000000-0007-4000-8000-000000000004'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'An automobile component plant in Pimpri-Chinchwad suspends its assembly line for twelve days because a critical stamping press breaks down and alloy steel deliveries are halted by a supplier strike. What type of industrial unemployment do the plant''s workers experience during this halt?', 'Frictional unemployment', 'Cyclical unemployment', 'Disguised unemployment', 'Educated unemployment', 'A', 'According to Chapter 7 (Textbook p. 45), frictional unemployment is caused by temporary disruptions such as breakdown of machinery, power failure, shortage of raw materials, or strikes by workers. Unlike structural or cyclical unemployment, frictional unemployment is temporary in nature and resolves once production inputs and machinery are restored.'),
    ('60000000-0007-4000-8000-000000000005'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'A 21-year-old youth from a poor rural household in Vidarbha enrols in a Ministry of Rural Development placement-linked skill training programme designed to secure regular wage employment. Which specific government scheme in Chapter 7 matches this initiative?', 'Swarna Jayanti Shahari Rozgar Yojana (SJSRY)', 'Deen Dayal Upadhyaya Grameen Kaushalya Yojana (DDU-GKY) 2014', 'Pradhan Mantri Rozgar Yojana (PMRY)', 'Jawahar Rozgar Yojana (JRY)', 'B', 'Chapter 7 (Textbook p. 48) identifies Deen Dayal Upadhyaya Grameen Kaushalya Yojana (announced 23 September 2014) as a placement-linked skill training programme under the Ministry of Rural Development. It specifically targets rural youth from poor families aged 15-35 years to reduce poverty and provide sustainable regular-wage employment.'),
    ('60000000-0007-4000-8000-000000000006'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'Which age bracket defines the "working age group" used to measure unemployment in India according to Chapter 7?', '14 to 65 years', '15 to 59 years', '18 to 60 years', '21 to 58 years', 'B', 'Chapter 7 (Textbook p. 43) defines unemployment as a situation in which people in the age group of 15 to 59 years are able and willing to work at the prevailing wage rate but are unable to get a job. This 15-59 bracket represents India''s economically active working-age population.'),
    ('60000000-0007-4000-8000-000000000007'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'According to the National Sample Survey Organization (NSSO) norms cited in Chapter 7, how is a worker classified if they find work for 15 to 28 hours a week?', 'Employed on a standard basis', 'Completely unemployed', 'Underemployed', 'Voluntarily unemployed', 'C', 'Under NSSO measurement norms in Chapter 7 (Textbook pp. 43-44), a person working less than 14 hours per week is treated as unemployed, a person working 15-28 hours a week is classified as underemployed, and a person working 8 hours per day for 273 days a year is considered employed on a standard basis.'),
    ('60000000-0007-4000-8000-000000000008'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'Consider the following two statements based on Chapter 7:
Statement 1: The Employment Guarantee Scheme (EGS) was first introduced by the Government of Maharashtra on 28th March 1972 to provide productive rural employment.
Statement 2: Under the Swarna Jayanti Shahari Rozgar Yojana (SJSRY), the Central and State governments share the programme cost in a 50:50 ratio.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is accurate: Maharashtra pioneered the Employment Guarantee Scheme (EGS) on 28th March 1972, and its success inspired replication across other states (Textbook p. 47). Statement 2 is incorrect because under SJSRY (launched December 1997 for urban unemployed and underemployed), the Central Government shares 75% of the cost and the State Government shares 25% (Textbook p. 48).'),
    ('60000000-0007-4000-8000-000000000009'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'Which sequence accurately reflects the restructuring and merger of rural self-employment programmes documented in Chapter 7?', 'PMRY (1993) and EGS (1972) were merged into MGNREGS in October 2009', 'IRDP and TRYSEM (1979) were restructured/merged into Swarnajayanti Gram Swarozgar Yojana (SGSY) in April 1999', 'Jawahar Rozgar Yojana (1989) was merged into SJSRY in December 1997', 'DDU-GKY (2014) was merged into Pradhan Mantri Kaushal Vikas Yojana in 2016', 'B', 'Chapter 7 (Textbook pp. 47-48) notes that Swarnajayanti Gram Swarozgar Yojana (SGSY) was launched in April 1999 after restructuring the Integrated Rural Development Programme (IRDP) and allied schemes, and TRYSEM (initiated in 1979 to train 2 lakh rural youth annually) was also merged into SGSY in April 1999. Meanwhile, JRY (1989) was renamed Jawahar Gram Samrudhi Yojana (JGSY) in April 1999.'),
    ('60000000-0007-4000-8000-000000000010'::uuid, 'economics', 'economics-ch7-mcq', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 'Based on Table 7.1 (Extent of Unemployment in India, EPW 2014) and Section A(2) of Chapter 7, which period recorded the highest unemployment rate in the table, and roughly what share of the rural labour force is estimated to be disguisedly unemployed?', '2011-12 at 2.2%, with nearly 35% rural disguised unemployment', '2004-05 at 2.4%, with nearly 20% rural disguised unemployment', '1999-2000 at 2.2%, with nearly 12% rural disguised unemployment', '2009-10 at 2.1%, with nearly 40% rural disguised unemployment', 'B', 'In Table 7.1 (Textbook p. 45), India''s unemployment rate was 2.0% (1993-94), 2.2% (1999-2000), peaked at 2.4% with 11.17 million unemployed in 2004-05, moved to 2.1% (2009-10), and stood at 2.2% (2011-12). Furthermore, Chapter 7 (p. 44) states that nearly 20% of India''s rural labour force is estimated to be disguisedly unemployed due to overcrowding in agriculture.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '20 seconds'
from (
  values
    ('60000000-0007-4000-8000-000000000001'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 1, 'In Economics, unemployment is not merely being idle; it must be studied with respect to which four specific aspects mentioned in Chapter 7?', 'Literacy level, family size, asset ownership, and inflation', 'Nature, working age group, demand for and supply of labour, and prevailing wage rate', 'Birth rate, death rate, migration speed, and bank deposits', 'Export tariffs, foreign investment, calorie intake, and ration cards', 'B', 'Under "Meaning of Unemployment" in Chapter 7 (Textbook p. 43), Economics studies unemployment specifically with respect to (a) nature of work, (b) working age group (15 to 59 years), (c) demand for and supply of labour, and (d) prevailing wage rate. Only people in the working age group who are able and willing to work at the prevailing wage yet find no job are counted as unemployed.'),
    ('60000000-0007-4000-8000-000000000002'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 2, 'How does Chapter 7 distinguish "Voluntary Unemployment" from "Involuntary Unemployment"?', 'Voluntary unemployment occurs in villages, whereas involuntary unemployment occurs only in cities', 'Voluntary unemployment is when a fit person chooses not to work, whereas involuntary unemployment occurs when willing workers find no jobs due to excess labour supply', 'Voluntary unemployment lasts 5-7 months a year, whereas involuntary unemployment lasts 100 days', 'Voluntary unemployment means zero marginal productivity, whereas involuntary unemployment means working 273 days', 'B', 'As stated in Chapter 7 ("You should know", Textbook p. 44), involuntary unemployment refers to a situation in which people are willing to work at the prevailing wage, but no work exists because labour supply exceeds labour demand. Voluntary unemployment is a form of self-unemployment where a person is physically fit to work yet unwilling to work.'),
    ('60000000-0007-4000-8000-000000000003'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 3, 'Why is "Structural Unemployment" described in Chapter 7 as a long-term phenomenon rather than a short-term disruption?', 'It is triggered only by brief electricity blackouts or machinery repairs', 'It occurs only during winter slack months in sugar factories', 'It arises from drastic shifts in the economic structure causing a mismatch between workers'' skills and available jobs', 'It depends solely on workers temporarily waiting for higher salaries', 'C', 'Chapter 7 (Textbook p. 45) explains that structural unemployment arises from drastic changes in a country''s economic structure caused by policy shifts, capital shortages, or regional relocation of industries. Because workers'' existing skills no longer match newly available jobs (such as horse-cart operators vs auto-rickshaws or manual typists vs computer operators), it persists over the long term.'),
    ('60000000-0007-4000-8000-000000000004'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 4, 'An automobile component plant in Pimpri-Chinchwad suspends its assembly line for twelve days because a critical stamping press breaks down and alloy steel deliveries are halted by a supplier strike. What type of industrial unemployment do the plant''s workers experience during this halt?', 'Frictional unemployment', 'Cyclical unemployment', 'Disguised unemployment', 'Educated unemployment', 'A', 'According to Chapter 7 (Textbook p. 45), frictional unemployment is caused by temporary disruptions such as breakdown of machinery, power failure, shortage of raw materials, or strikes by workers. Unlike structural or cyclical unemployment, frictional unemployment is temporary in nature and resolves once production inputs and machinery are restored.'),
    ('60000000-0007-4000-8000-000000000005'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 5, 'A 21-year-old youth from a poor rural household in Vidarbha enrols in a Ministry of Rural Development placement-linked skill training programme designed to secure regular wage employment. Which specific government scheme in Chapter 7 matches this initiative?', 'Swarna Jayanti Shahari Rozgar Yojana (SJSRY)', 'Deen Dayal Upadhyaya Grameen Kaushalya Yojana (DDU-GKY) 2014', 'Pradhan Mantri Rozgar Yojana (PMRY)', 'Jawahar Rozgar Yojana (JRY)', 'B', 'Chapter 7 (Textbook p. 48) identifies Deen Dayal Upadhyaya Grameen Kaushalya Yojana (announced 23 September 2014) as a placement-linked skill training programme under the Ministry of Rural Development. It specifically targets rural youth from poor families aged 15-35 years to reduce poverty and provide sustainable regular-wage employment.'),
    ('60000000-0007-4000-8000-000000000006'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 6, 'Which age bracket defines the "working age group" used to measure unemployment in India according to Chapter 7?', '14 to 65 years', '15 to 59 years', '18 to 60 years', '21 to 58 years', 'B', 'Chapter 7 (Textbook p. 43) defines unemployment as a situation in which people in the age group of 15 to 59 years are able and willing to work at the prevailing wage rate but are unable to get a job. This 15-59 bracket represents India''s economically active working-age population.'),
    ('60000000-0007-4000-8000-000000000007'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 7, 'According to the National Sample Survey Organization (NSSO) norms cited in Chapter 7, how is a worker classified if they find work for 15 to 28 hours a week?', 'Employed on a standard basis', 'Completely unemployed', 'Underemployed', 'Voluntarily unemployed', 'C', 'Under NSSO measurement norms in Chapter 7 (Textbook pp. 43-44), a person working less than 14 hours per week is treated as unemployed, a person working 15-28 hours a week is classified as underemployed, and a person working 8 hours per day for 273 days a year is considered employed on a standard basis.'),
    ('60000000-0007-4000-8000-000000000008'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 8, 'Consider the following two statements based on Chapter 7:
Statement 1: The Employment Guarantee Scheme (EGS) was first introduced by the Government of Maharashtra on 28th March 1972 to provide productive rural employment.
Statement 2: Under the Swarna Jayanti Shahari Rozgar Yojana (SJSRY), the Central and State governments share the programme cost in a 50:50 ratio.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is accurate: Maharashtra pioneered the Employment Guarantee Scheme (EGS) on 28th March 1972, and its success inspired replication across other states (Textbook p. 47). Statement 2 is incorrect because under SJSRY (launched December 1997 for urban unemployed and underemployed), the Central Government shares 75% of the cost and the State Government shares 25% (Textbook p. 48).'),
    ('60000000-0007-4000-8000-000000000009'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 9, 'Which sequence accurately reflects the restructuring and merger of rural self-employment programmes documented in Chapter 7?', 'PMRY (1993) and EGS (1972) were merged into MGNREGS in October 2009', 'IRDP and TRYSEM (1979) were restructured/merged into Swarnajayanti Gram Swarozgar Yojana (SGSY) in April 1999', 'Jawahar Rozgar Yojana (1989) was merged into SJSRY in December 1997', 'DDU-GKY (2014) was merged into Pradhan Mantri Kaushal Vikas Yojana in 2016', 'B', 'Chapter 7 (Textbook pp. 47-48) notes that Swarnajayanti Gram Swarozgar Yojana (SGSY) was launched in April 1999 after restructuring the Integrated Rural Development Programme (IRDP) and allied schemes, and TRYSEM (initiated in 1979 to train 2 lakh rural youth annually) was also merged into SGSY in April 1999. Meanwhile, JRY (1989) was renamed Jawahar Gram Samrudhi Yojana (JGSY) in April 1999.'),
    ('60000000-0007-4000-8000-000000000010'::uuid, 'economics-ch7-mcq', 'economics', 'Economics - Chapter 7: Unemployment in India (MCQ Test)', 10, true, 10, 'Based on Table 7.1 (Extent of Unemployment in India, EPW 2014) and Section A(2) of Chapter 7, which period recorded the highest unemployment rate in the table, and roughly what share of the rural labour force is estimated to be disguisedly unemployed?', '2011-12 at 2.2%, with nearly 35% rural disguised unemployment', '2004-05 at 2.4%, with nearly 20% rural disguised unemployment', '1999-2000 at 2.2%, with nearly 12% rural disguised unemployment', '2009-10 at 2.1%, with nearly 40% rural disguised unemployment', 'B', 'In Table 7.1 (Textbook p. 45), India''s unemployment rate was 2.0% (1993-94), 2.2% (1999-2000), peaked at 2.4% with 11.17 million unemployed in 2004-05, moved to 2.1% (2009-10), and stood at 2.2% (2011-12). Furthermore, Chapter 7 (p. 44) states that nearly 20% of India''s rural labour force is estimated to be disguisedly unemployed due to overcrowding in agriculture.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- ECONOMICS Chapter 8: Poverty in India (economics-ch8-mcq)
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
  v.explanation,
  now() - interval '30 seconds'
from (
  values
    ('60000000-0008-4000-8000-000000000001'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'Why does Chapter 8 explain that "Relative Poverty" can be reduced through policy measures but can never be completely eradicated anywhere in the world?', 'Because minimum calorie standards change every six months across villages', 'Because relative poverty is judged by comparing unequal levels of income, wealth, and consumption across sections of society', 'Because NITI Aayog defines relative poverty solely for developed countries', 'Because food-grain subsidies automatically eliminate income differences', 'B', 'Chapter 8 (Textbook p. 51) clarifies that relative poverty is measured by comparing relative standards of living-differences in income, wealth, consumption, and economic inactivity-between richer and poorer sections. Since some disparity in living standards exists in every country, relative poverty is a universal phenomenon that can be narrowed, unlike absolute poverty which can be completely eradicated.'),
    ('60000000-0008-4000-8000-000000000002'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'In Prof. Ragnar Nurkse''s "Vicious Circle of Poverty" (Fig. 8.2), which sequential chain of factors keeps low-income economies trapped in low employment?', 'Low per capita income -> High savings -> High investment -> Lower consumer demand', 'Low per capita income -> Low savings -> Low capital formation -> Low investment -> Low production -> Less employment', 'High inflation -> High exports -> High capital formation -> Less employment', 'Low agricultural output -> Higher progressive taxes -> Higher rural credit -> Less employment', 'B', 'Prof. Ragnar Nurkse''s Vicious Circle of Poverty (Textbook pp. 53-54, Fig. 8.2) shows how poverty reproduces itself: Low National Income leads to Low Per Capita Income, which causes Low Savings, leading to Low Capital Formation, Low Investment, Low Production, and finally Less Employment-feeding back into Low National Income.'),
    ('60000000-0008-4000-8000-000000000003'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'How does the modern concept of "Multi-dimensional Poverty" enlarge upon the conventional definition of poverty in Chapter 8?', 'It replaces food and shelter measurements with stock market indices', 'It covers both material deprivations (health, education, roads, electricity, drinking water, sanitation) and non-material deprivation (social discrimination)', 'It applies exclusively to industrial workers in Tier-II cities', 'It considers only calorie intake while ignoring housing and healthcare', 'B', 'Chapter 8 (Textbook p. 50) contrasts conventional poverty-limited to basic food, clothing, and shelter-with multi-dimensional poverty. Multi-dimensional poverty encompasses deprivation in both material dimensions (food, shelter, health, education, roads, electricity, safe water, sanitation) and non-material dimensions associated with social discrimination.'),
    ('60000000-0008-4000-8000-000000000004'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'Repeated droughts and debt push a small farmer''s family from Marathwada to relocate to Mumbai, where they live in an unserviced settlement and earn irregular daily wages without social protection. Which process described in Chapter 8 does this scenario illustrate?', 'Spillover of rural poverty driving urban poverty and growth of slums and the informal sector', 'Progressive income taxation reducing urban inequality', 'Financial inclusion through nationalised bank branches', 'Optimum population balance raising rural productivity', 'A', 'Chapter 8 (Textbook p. 52) states that urban poverty is largely attributed to the spillover effects of migration among the rural poor alongside lack of affordable housing, illiteracy, and slow industrial growth. This forced rural-to-urban migration expands urban slums and the unregulated informal sector.'),
    ('60000000-0008-4000-8000-000000000005'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'To ensure low-income households obtain essential food-grains at affordable rates during rising food prices while ensuring fair compensation for agricultural labourers, which pair of general poverty-eradication measures from Chapter 8 works together?', 'Public Distribution System (PDS) and Minimum Wages Act (1948)', 'Progressive Income Tax and Slum Rehabilitation', 'Bank Nationalisation (1980) and Rural Electrification', 'Family Welfare Programme and Higher Education Loans', 'A', 'Under General Measures to Eradicate Poverty (Textbook p. 55), the Minimum Wages Act (passed in 1948 and revised periodically) ensures fair wages to agricultural and industrial workers, while the Public Distribution System (PDS) provides food-grains at highly subsidized rates through fair-price ration shops to guarantee food security.'),
    ('60000000-0008-4000-8000-000000000006'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'At what threshold did the World Bank define the International Poverty Line (at 2011 PPP prices), and what share of India''s population lived below it according to Chapter 8?', '$1.25 per capita per day; 29.5% of India''s population', '$1.90 per capita per day; 21.2% of India''s population', '$2.50 per capita per day; 30.9% of India''s population', '$3.10 per capita per day; 17.4% of India''s population', 'B', 'Chapter 8 (Textbook p. 52 & Glossary p. 73) notes that the World Bank defined the International Poverty Line at $1.90 per capita per day at 2011 prices on a Purchasing Power Parity (PPP) basis. Measured against this benchmark, 21.2% of India''s population lived below the poverty line.'),
    ('60000000-0008-4000-8000-000000000007'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'According to the Expert Group chaired by Dr. C. Rangarajan (Report submitted June 2014, Table 8.1), what were the monthly per capita consumption expenditure poverty lines for rural and urban India in 2011-12?', 'Rural: Rs. 816/month; Urban: Rs. 1,000/month', 'Rural: Rs. 972/month; Urban: Rs. 1,407/month', 'Rural: Rs. 1,120/month; Urban: Rs. 1,580/month', 'Rural: Rs. 750/month; Urban: Rs. 1,200/month', 'B', 'Table 8.1 in Chapter 8 (Textbook p. 53) presents the Rangarajan Committee''s 2011-12 poverty estimates: a rural consumption expenditure poverty line of Rs. 972 per month (Rs. 32 per day per person, giving 30.9% rural poverty) and an urban line of Rs. 1,407 per month (Rs. 47 per day per person, giving 26.4% urban poverty), with a 29.5% overall poverty ratio.'),
    ('60000000-0008-4000-8000-000000000008'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'Consider the following two statements based on Chapter 8:
Statement 1: The UN Sustainable Development Goals (SDGs), adopted in September 2015, contain 17 goals and 169 targets to be achieved by 2030, with SDG1 committed to ending poverty.
Statement 2: To expand affordable credit and financial inclusion for the poor, India carried out nationalization of banks in 1952 and 1979.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct ("You should know", Textbook p. 54): adopted in September 2015, the 17 UN SDGs have 169 targets for 2030, and India is a signatory committed to SDG1 (poverty eradication). Statement 2 is incorrect because nationalization of banks in India took place in 1969 and 1980 (Textbook p. 55), not 1952 and 1979.'),
    ('60000000-0008-4000-8000-000000000009'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'According to Table 8.2 (State-wise Poverty Ratios 2011-12, Economic Survey 2017-18) in Chapter 8, which states recorded the highest and lowest poverty ratios respectively, and what was Maharashtra''s poverty ratio?', 'Highest: Bihar (33.7%); Lowest: Punjab (8.3%); Maharashtra: 20.9%', 'Highest: Chhattisgarh (39.9%); Lowest: Kerala (7.1%); Maharashtra: 17.4%', 'Highest: Jharkhand (36.9%); Lowest: Himachal Pradesh (8.1%); Maharashtra: 16.6%', 'Highest: Odisha (32.6%); Lowest: Andhra Pradesh (9.2%); Maharashtra: 14.7%', 'B', 'Table 8.2 in Chapter 8 (Textbook p. 53) lists 2011-12 state-wise poverty ratios from the Economic Survey 2017-18. Among all listed states, Chhattisgarh recorded the highest ratio at 39.9% (followed by Jharkhand at 36.9% and Bihar at 33.7%), Kerala recorded the lowest at 7.1% (followed by Himachal Pradesh at 8.1%), and Maharashtra stood at 17.4%.'),
    ('60000000-0008-4000-8000-000000000010'::uuid, 'economics', 'economics-ch8-mcq', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 'Which set correctly summarizes all four objectives served by establishing a "Poverty Line" as outlined in Chapter 8?', 'Setting bank interest rates, fixing import tariffs, measuring GST collections, and regulating stock exchanges', 'Determining APL and BPL populations, identifying poor households via consumption expenditure, tracking poverty across time/regions, and estimating required anti-poverty expenditure', 'Counting disguised rural workers, setting urban minimum wages, allocating rail budgets, and calculating birth rates', 'Replacing progressive income tax, benchmarking export zones, auditing PSUs, and defining demographic transition stages', 'B', 'Chapter 8 (Textbook p. 51) lists four exact objectives of the poverty line: (1) determining the population living Above Poverty Line (APL) and Below Poverty Line (BPL), (2) identifying the poor using household consumption expenditure, (3) tracking poverty over time and comparing across regions, and (4) estimating expenditure required for poverty alleviation programmes.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '30 seconds'
from (
  values
    ('60000000-0008-4000-8000-000000000001'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 1, 'Why does Chapter 8 explain that "Relative Poverty" can be reduced through policy measures but can never be completely eradicated anywhere in the world?', 'Because minimum calorie standards change every six months across villages', 'Because relative poverty is judged by comparing unequal levels of income, wealth, and consumption across sections of society', 'Because NITI Aayog defines relative poverty solely for developed countries', 'Because food-grain subsidies automatically eliminate income differences', 'B', 'Chapter 8 (Textbook p. 51) clarifies that relative poverty is measured by comparing relative standards of living-differences in income, wealth, consumption, and economic inactivity-between richer and poorer sections. Since some disparity in living standards exists in every country, relative poverty is a universal phenomenon that can be narrowed, unlike absolute poverty which can be completely eradicated.'),
    ('60000000-0008-4000-8000-000000000002'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 2, 'In Prof. Ragnar Nurkse''s "Vicious Circle of Poverty" (Fig. 8.2), which sequential chain of factors keeps low-income economies trapped in low employment?', 'Low per capita income -> High savings -> High investment -> Lower consumer demand', 'Low per capita income -> Low savings -> Low capital formation -> Low investment -> Low production -> Less employment', 'High inflation -> High exports -> High capital formation -> Less employment', 'Low agricultural output -> Higher progressive taxes -> Higher rural credit -> Less employment', 'B', 'Prof. Ragnar Nurkse''s Vicious Circle of Poverty (Textbook pp. 53-54, Fig. 8.2) shows how poverty reproduces itself: Low National Income leads to Low Per Capita Income, which causes Low Savings, leading to Low Capital Formation, Low Investment, Low Production, and finally Less Employment-feeding back into Low National Income.'),
    ('60000000-0008-4000-8000-000000000003'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 3, 'How does the modern concept of "Multi-dimensional Poverty" enlarge upon the conventional definition of poverty in Chapter 8?', 'It replaces food and shelter measurements with stock market indices', 'It covers both material deprivations (health, education, roads, electricity, drinking water, sanitation) and non-material deprivation (social discrimination)', 'It applies exclusively to industrial workers in Tier-II cities', 'It considers only calorie intake while ignoring housing and healthcare', 'B', 'Chapter 8 (Textbook p. 50) contrasts conventional poverty-limited to basic food, clothing, and shelter-with multi-dimensional poverty. Multi-dimensional poverty encompasses deprivation in both material dimensions (food, shelter, health, education, roads, electricity, safe water, sanitation) and non-material dimensions associated with social discrimination.'),
    ('60000000-0008-4000-8000-000000000004'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 4, 'Repeated droughts and debt push a small farmer''s family from Marathwada to relocate to Mumbai, where they live in an unserviced settlement and earn irregular daily wages without social protection. Which process described in Chapter 8 does this scenario illustrate?', 'Spillover of rural poverty driving urban poverty and growth of slums and the informal sector', 'Progressive income taxation reducing urban inequality', 'Financial inclusion through nationalised bank branches', 'Optimum population balance raising rural productivity', 'A', 'Chapter 8 (Textbook p. 52) states that urban poverty is largely attributed to the spillover effects of migration among the rural poor alongside lack of affordable housing, illiteracy, and slow industrial growth. This forced rural-to-urban migration expands urban slums and the unregulated informal sector.'),
    ('60000000-0008-4000-8000-000000000005'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 5, 'To ensure low-income households obtain essential food-grains at affordable rates during rising food prices while ensuring fair compensation for agricultural labourers, which pair of general poverty-eradication measures from Chapter 8 works together?', 'Public Distribution System (PDS) and Minimum Wages Act (1948)', 'Progressive Income Tax and Slum Rehabilitation', 'Bank Nationalisation (1980) and Rural Electrification', 'Family Welfare Programme and Higher Education Loans', 'A', 'Under General Measures to Eradicate Poverty (Textbook p. 55), the Minimum Wages Act (passed in 1948 and revised periodically) ensures fair wages to agricultural and industrial workers, while the Public Distribution System (PDS) provides food-grains at highly subsidized rates through fair-price ration shops to guarantee food security.'),
    ('60000000-0008-4000-8000-000000000006'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 6, 'At what threshold did the World Bank define the International Poverty Line (at 2011 PPP prices), and what share of India''s population lived below it according to Chapter 8?', '$1.25 per capita per day; 29.5% of India''s population', '$1.90 per capita per day; 21.2% of India''s population', '$2.50 per capita per day; 30.9% of India''s population', '$3.10 per capita per day; 17.4% of India''s population', 'B', 'Chapter 8 (Textbook p. 52 & Glossary p. 73) notes that the World Bank defined the International Poverty Line at $1.90 per capita per day at 2011 prices on a Purchasing Power Parity (PPP) basis. Measured against this benchmark, 21.2% of India''s population lived below the poverty line.'),
    ('60000000-0008-4000-8000-000000000007'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 7, 'According to the Expert Group chaired by Dr. C. Rangarajan (Report submitted June 2014, Table 8.1), what were the monthly per capita consumption expenditure poverty lines for rural and urban India in 2011-12?', 'Rural: Rs. 816/month; Urban: Rs. 1,000/month', 'Rural: Rs. 972/month; Urban: Rs. 1,407/month', 'Rural: Rs. 1,120/month; Urban: Rs. 1,580/month', 'Rural: Rs. 750/month; Urban: Rs. 1,200/month', 'B', 'Table 8.1 in Chapter 8 (Textbook p. 53) presents the Rangarajan Committee''s 2011-12 poverty estimates: a rural consumption expenditure poverty line of Rs. 972 per month (Rs. 32 per day per person, giving 30.9% rural poverty) and an urban line of Rs. 1,407 per month (Rs. 47 per day per person, giving 26.4% urban poverty), with a 29.5% overall poverty ratio.'),
    ('60000000-0008-4000-8000-000000000008'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 8, 'Consider the following two statements based on Chapter 8:
Statement 1: The UN Sustainable Development Goals (SDGs), adopted in September 2015, contain 17 goals and 169 targets to be achieved by 2030, with SDG1 committed to ending poverty.
Statement 2: To expand affordable credit and financial inclusion for the poor, India carried out nationalization of banks in 1952 and 1979.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct ("You should know", Textbook p. 54): adopted in September 2015, the 17 UN SDGs have 169 targets for 2030, and India is a signatory committed to SDG1 (poverty eradication). Statement 2 is incorrect because nationalization of banks in India took place in 1969 and 1980 (Textbook p. 55), not 1952 and 1979.'),
    ('60000000-0008-4000-8000-000000000009'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 9, 'According to Table 8.2 (State-wise Poverty Ratios 2011-12, Economic Survey 2017-18) in Chapter 8, which states recorded the highest and lowest poverty ratios respectively, and what was Maharashtra''s poverty ratio?', 'Highest: Bihar (33.7%); Lowest: Punjab (8.3%); Maharashtra: 20.9%', 'Highest: Chhattisgarh (39.9%); Lowest: Kerala (7.1%); Maharashtra: 17.4%', 'Highest: Jharkhand (36.9%); Lowest: Himachal Pradesh (8.1%); Maharashtra: 16.6%', 'Highest: Odisha (32.6%); Lowest: Andhra Pradesh (9.2%); Maharashtra: 14.7%', 'B', 'Table 8.2 in Chapter 8 (Textbook p. 53) lists 2011-12 state-wise poverty ratios from the Economic Survey 2017-18. Among all listed states, Chhattisgarh recorded the highest ratio at 39.9% (followed by Jharkhand at 36.9% and Bihar at 33.7%), Kerala recorded the lowest at 7.1% (followed by Himachal Pradesh at 8.1%), and Maharashtra stood at 17.4%.'),
    ('60000000-0008-4000-8000-000000000010'::uuid, 'economics-ch8-mcq', 'economics', 'Economics - Chapter 8: Poverty in India (MCQ Test)', 10, true, 10, 'Which set correctly summarizes all four objectives served by establishing a "Poverty Line" as outlined in Chapter 8?', 'Setting bank interest rates, fixing import tariffs, measuring GST collections, and regulating stock exchanges', 'Determining APL and BPL populations, identifying poor households via consumption expenditure, tracking poverty across time/regions, and estimating required anti-poverty expenditure', 'Counting disguised rural workers, setting urban minimum wages, allocating rail budgets, and calculating birth rates', 'Replacing progressive income tax, benchmarking export zones, auditing PSUs, and defining demographic transition stages', 'B', 'Chapter 8 (Textbook p. 51) lists four exact objectives of the poverty line: (1) determining the population living Above Poverty Line (APL) and Below Poverty Line (BPL), (2) identifying the poor using household consumption expenditure, (3) tracking poverty over time and comparing across regions, and (4) estimating expenditure required for poverty alleviation programmes.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- ECONOMICS Chapter 9: Economic Policy of India Since 1991 (economics-ch9-mcq)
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
  v.explanation,
  now() - interval '40 seconds'
from (
  values
    ('60000000-0009-4000-8000-000000000001'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Under the New Industrial Policy of 1991 described in Chapter 9, how did the fundamental role of the State in India''s industrial economy transform?', 'From an advisory observer to a strict controller of private production limits', 'From a controller and regulator to a facilitator, co-ordinator, inspirer, and supervisor', 'From a promoter of global trade to a sole monopoly owner of banking and insurance', 'From a regulator of public units to an agency setting fixed commercial bank interest rates', 'B', 'Chapter 9 (Textbook p. 57) explains that the 1991 new industrial policy introduced radical reforms to unshackle India''s industry from rigid bureaucratic controls. Instead of acting as a controller and regulator, the State shifted to playing the role of a facilitator, co-ordinator, inspirer, and supervisor.'),
    ('60000000-0009-4000-8000-000000000002'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'What is the core conceptual distinction between "Liberalisation" and "Privatisation" within the New Economic Policy of 1991?', 'Liberalisation removes barriers to market freedom and competition, whereas privatisation transfers ownership or management/control from public to private sector', 'Liberalisation applies only to rural farming, whereas privatisation applies only to foreign trade', 'Liberalisation reserves industries for government monopolies, whereas privatisation bans foreign banks', 'Liberalisation eliminates all taxes, whereas privatisation eliminates all imports', 'A', 'Chapter 9 (Textbook pp. 58-59) defines liberalisation as economic freedom-reducing or removing barriers in market mechanisms so producers and consumers act freely. Privatisation, by contrast, reduces public-sector involvement by transferring ownership, management, or control of public enterprises to the private sector.'),
    ('60000000-0009-4000-8000-000000000003'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Under "Major Failures" of the 1991 Economic Policy in Chapter 9, why does the textbook state that the "welfare aspect" has taken a backseat?', 'Because government stopped collecting income tax after 1991', 'Because privatisation of essential services like health, communication, and education led to exorbitant charges and fees for profit maximisation', 'Because farmers refused to diversify into horticulture and floriculture', 'Because export incentives in Special Economic Zones lowered hospital funding', 'B', 'Point 5 under "Major Failures" in Chapter 9 (Textbook p. 62) explains that privatisation of essential services such as healthcare, communication, and education resulted in exorbitant charges and fees driven by profit maximisation. Consequently, social welfare and affordable public access took a backseat.'),
    ('60000000-0009-4000-8000-000000000004'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'A large Indian manufacturing conglomerate with total assets of Rs. 140 crores wants to expand its plant capacity and merge with a smaller domestic firm in 1994 without needing prior Central Government clearance. Which pre-1991 legal hurdle was abolished to enable this decision?', 'Foreign Exchange Management Act (FEMA)', 'Monopolies and Restrictive Trade Practices (MRTP) Act of 1969', 'Insurance Regulatory and Development Authority (IRDA) Act of 1999', 'EXIM Trade Policy', 'B', 'Chapter 9 (Textbook pp. 57, 59) explains that under the MRTP Act of 1969, companies possessing assets of Rs. 100 crores or more were classified as MRTP firms and faced strict restrictions requiring Central Government approval for establishment, expansion, or mergers. Abolishing the MRTP Act under NEP 1991 freed large firms to take investment decisions based on market demand.'),
    ('60000000-0009-4000-8000-000000000005'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'When a persistently loss-making public sector enterprise is shut down as part of industrial restructuring, its retrenched employees and voluntary retirees are provided financial compensation and rehabilitation support. Which institution set up under Privatisation in Chapter 9 handles this responsibility?', 'Securities and Exchange Board of India (SEBI)', 'National Renewal Board (NRB)', 'Special Economic Zone Authority (SEZ)', 'Insurance Regulatory and Development Authority (IRDA)', 'B', 'According to Chapter 9 (Textbook p. 59), while the Board of Industrial and Financial Reconstruction (BIFR) took decisions regarding sick PSUs (188 cases referred by end of 1996), closure threatened workers with joblessness. To address this, the government created the National Renewal Board (NRB) to provide compensation to retrenched workers and those seeking voluntary retirement.'),
    ('60000000-0009-4000-8000-000000000006'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Which pair of crisis indicators accurately describes the condition of the Indian economy in mid-1991 immediately prior to adopting the New Economic Policy?', 'Foreign currency assets barely covered two weeks of imports (June 1991) and annual inflation reached 16.7% (August 1991)', 'Foreign exchange reserves covered six months of imports and inflation stood at 4.5%', 'Fiscal surplus reached 5% of GDP and inflation dropped to 2.1%', 'Capital account convertibility caused a 20% drop in import bills', 'A', 'Chapter 9 (Textbook p. 57) opens by detailing the severity of India''s 1991 macroeconomic crisis: at the end of June 1991, foreign currency assets had shrunk to barely finance two weeks of imports, while the annual rate of inflation surged to 16.7% in August 1991 alongside persistent fiscal deficits.'),
    ('60000000-0009-4000-8000-000000000007'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Under the liberalisation measures detailed in Chapter 9, on which exact date was SEBI established, and which legislation replaced FERA (1973)?', 'SEBI established 12th April 1992; FERA replaced by FEMA (1999)', 'SEBI established 1st January 1995; FERA replaced by IRDA (1999)', 'SEBI established 15th March 1991; FERA replaced by MRTP (1999)', 'SEBI established 2nd October 1992; FERA replaced by BIFR (1996)', 'A', 'Chapter 9 (Textbook p. 59 & Glossary p. 72) records that the Securities and Exchange Board of India (SEBI) was established on 12th April 1992 to protect securities investors and regulate the capital market. To bring flexibility to foreign exchange laws, the strict Foreign Exchange Regulation Act (FERA, 1973) was replaced by the Foreign Exchange Management Act (FEMA, 1999).'),
    ('60000000-0009-4000-8000-000000000008'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Consider the following two statements based on Chapter 9:
Statement 1: To encourage small-scale sector units under the 1991 policy, their investment limit was increased from Rs. 1 crore to Rs. 5 crores.
Statement 2: Under globalisation, India made the Rupee fully convertible for both current account and capital account transactions simultaneously.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct: Chapter 9 (Textbook p. 57) states that the investment limit for small-sector units was raised from Rs. 1 crore to Rs. 5 crores to boost output, employment, and exports. Statement 2 is incorrect because India made the Rupee''s flexible exchange rate fully convertible only on current account transactions (Textbook p. 61), not capital account transactions.'),
    ('60000000-0009-4000-8000-000000000009'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Introduced by the Government of India in 2002, how do the eligibility criteria for "Miniratna Category-I" public sector companies differ from "Miniratna Category-II" companies?', 'Category-I requires 5 consecutive years of profit with Rs. 100 crore revenue; Category-II requires 1 year of profit', 'Category-I requires continuous profit for the last 3 years with pre-tax profit of Rs. 30 crores or more in at least one year; Category-II requires continuous profit for 3 years plus a positive net worth', 'Category-I applies exclusively to private banks; Category-II applies exclusively to insurance companies', 'Category-I was created in 2009 to build Indian MNCs; Category-II was restricted to railways and atomic energy', 'B', 'Chapter 9 (Textbook p. 60) explains that Miniratna status was introduced in 2002 with two tiers: Miniratna Category-I PSUs must have earned profits continuously for the last three years with pre-tax profit of Rs. 30 crores or more in at least one of those three years; Miniratna Category-II PSUs must have made continuous profits for three years and maintain a positive net worth. Maharatna status came later in 2009.'),
    ('60000000-0009-4000-8000-000000000010'::uuid, 'economics', 'economics-ch9-mcq', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 'Which statement accurately reflects the evolution of Foreign Direct Investment (FDI) limits and compulsory industrial licensing under India''s New Economic Policy as described in Chapter 9?', 'FDI started at 26% and was capped at 49%, while 18 industries still require mandatory industrial licensing', 'FDI was initially permitted up to 51% (later raised to 74% and 100% in specific industries), while compulsory licensing now applies to only four industries', 'FDI was allowed only in railways and atomic energy, while agro-based units require compulsory licensing', 'FDI was barred until 2002, when Maharatna companies were privatised', 'B', 'Chapter 9 (Textbook p. 57) details both shifts: Industrial Policy 1991 initially allowed FDI up to 51% in high-priority industries, later raising the ceiling to 74% and then 100% for specific sectors. Meanwhile, delicensing abolished licences for most businesses-leaving only 18 strategic industries initially, and currently only 4 (electronic aerospace & defence equipment, industrial explosives, hazardous chemicals/drugs/pharma, and cigarettes).')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '40 seconds'
from (
  values
    ('60000000-0009-4000-8000-000000000001'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 1, 'Under the New Industrial Policy of 1991 described in Chapter 9, how did the fundamental role of the State in India''s industrial economy transform?', 'From an advisory observer to a strict controller of private production limits', 'From a controller and regulator to a facilitator, co-ordinator, inspirer, and supervisor', 'From a promoter of global trade to a sole monopoly owner of banking and insurance', 'From a regulator of public units to an agency setting fixed commercial bank interest rates', 'B', 'Chapter 9 (Textbook p. 57) explains that the 1991 new industrial policy introduced radical reforms to unshackle India''s industry from rigid bureaucratic controls. Instead of acting as a controller and regulator, the State shifted to playing the role of a facilitator, co-ordinator, inspirer, and supervisor.'),
    ('60000000-0009-4000-8000-000000000002'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 2, 'What is the core conceptual distinction between "Liberalisation" and "Privatisation" within the New Economic Policy of 1991?', 'Liberalisation removes barriers to market freedom and competition, whereas privatisation transfers ownership or management/control from public to private sector', 'Liberalisation applies only to rural farming, whereas privatisation applies only to foreign trade', 'Liberalisation reserves industries for government monopolies, whereas privatisation bans foreign banks', 'Liberalisation eliminates all taxes, whereas privatisation eliminates all imports', 'A', 'Chapter 9 (Textbook pp. 58-59) defines liberalisation as economic freedom-reducing or removing barriers in market mechanisms so producers and consumers act freely. Privatisation, by contrast, reduces public-sector involvement by transferring ownership, management, or control of public enterprises to the private sector.'),
    ('60000000-0009-4000-8000-000000000003'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 3, 'Under "Major Failures" of the 1991 Economic Policy in Chapter 9, why does the textbook state that the "welfare aspect" has taken a backseat?', 'Because government stopped collecting income tax after 1991', 'Because privatisation of essential services like health, communication, and education led to exorbitant charges and fees for profit maximisation', 'Because farmers refused to diversify into horticulture and floriculture', 'Because export incentives in Special Economic Zones lowered hospital funding', 'B', 'Point 5 under "Major Failures" in Chapter 9 (Textbook p. 62) explains that privatisation of essential services such as healthcare, communication, and education resulted in exorbitant charges and fees driven by profit maximisation. Consequently, social welfare and affordable public access took a backseat.'),
    ('60000000-0009-4000-8000-000000000004'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 4, 'A large Indian manufacturing conglomerate with total assets of Rs. 140 crores wants to expand its plant capacity and merge with a smaller domestic firm in 1994 without needing prior Central Government clearance. Which pre-1991 legal hurdle was abolished to enable this decision?', 'Foreign Exchange Management Act (FEMA)', 'Monopolies and Restrictive Trade Practices (MRTP) Act of 1969', 'Insurance Regulatory and Development Authority (IRDA) Act of 1999', 'EXIM Trade Policy', 'B', 'Chapter 9 (Textbook pp. 57, 59) explains that under the MRTP Act of 1969, companies possessing assets of Rs. 100 crores or more were classified as MRTP firms and faced strict restrictions requiring Central Government approval for establishment, expansion, or mergers. Abolishing the MRTP Act under NEP 1991 freed large firms to take investment decisions based on market demand.'),
    ('60000000-0009-4000-8000-000000000005'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 5, 'When a persistently loss-making public sector enterprise is shut down as part of industrial restructuring, its retrenched employees and voluntary retirees are provided financial compensation and rehabilitation support. Which institution set up under Privatisation in Chapter 9 handles this responsibility?', 'Securities and Exchange Board of India (SEBI)', 'National Renewal Board (NRB)', 'Special Economic Zone Authority (SEZ)', 'Insurance Regulatory and Development Authority (IRDA)', 'B', 'According to Chapter 9 (Textbook p. 59), while the Board of Industrial and Financial Reconstruction (BIFR) took decisions regarding sick PSUs (188 cases referred by end of 1996), closure threatened workers with joblessness. To address this, the government created the National Renewal Board (NRB) to provide compensation to retrenched workers and those seeking voluntary retirement.'),
    ('60000000-0009-4000-8000-000000000006'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 6, 'Which pair of crisis indicators accurately describes the condition of the Indian economy in mid-1991 immediately prior to adopting the New Economic Policy?', 'Foreign currency assets barely covered two weeks of imports (June 1991) and annual inflation reached 16.7% (August 1991)', 'Foreign exchange reserves covered six months of imports and inflation stood at 4.5%', 'Fiscal surplus reached 5% of GDP and inflation dropped to 2.1%', 'Capital account convertibility caused a 20% drop in import bills', 'A', 'Chapter 9 (Textbook p. 57) opens by detailing the severity of India''s 1991 macroeconomic crisis: at the end of June 1991, foreign currency assets had shrunk to barely finance two weeks of imports, while the annual rate of inflation surged to 16.7% in August 1991 alongside persistent fiscal deficits.'),
    ('60000000-0009-4000-8000-000000000007'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 7, 'Under the liberalisation measures detailed in Chapter 9, on which exact date was SEBI established, and which legislation replaced FERA (1973)?', 'SEBI established 12th April 1992; FERA replaced by FEMA (1999)', 'SEBI established 1st January 1995; FERA replaced by IRDA (1999)', 'SEBI established 15th March 1991; FERA replaced by MRTP (1999)', 'SEBI established 2nd October 1992; FERA replaced by BIFR (1996)', 'A', 'Chapter 9 (Textbook p. 59 & Glossary p. 72) records that the Securities and Exchange Board of India (SEBI) was established on 12th April 1992 to protect securities investors and regulate the capital market. To bring flexibility to foreign exchange laws, the strict Foreign Exchange Regulation Act (FERA, 1973) was replaced by the Foreign Exchange Management Act (FEMA, 1999).'),
    ('60000000-0009-4000-8000-000000000008'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 8, 'Consider the following two statements based on Chapter 9:
Statement 1: To encourage small-scale sector units under the 1991 policy, their investment limit was increased from Rs. 1 crore to Rs. 5 crores.
Statement 2: Under globalisation, India made the Rupee fully convertible for both current account and capital account transactions simultaneously.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is correct: Chapter 9 (Textbook p. 57) states that the investment limit for small-sector units was raised from Rs. 1 crore to Rs. 5 crores to boost output, employment, and exports. Statement 2 is incorrect because India made the Rupee''s flexible exchange rate fully convertible only on current account transactions (Textbook p. 61), not capital account transactions.'),
    ('60000000-0009-4000-8000-000000000009'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 9, 'Introduced by the Government of India in 2002, how do the eligibility criteria for "Miniratna Category-I" public sector companies differ from "Miniratna Category-II" companies?', 'Category-I requires 5 consecutive years of profit with Rs. 100 crore revenue; Category-II requires 1 year of profit', 'Category-I requires continuous profit for the last 3 years with pre-tax profit of Rs. 30 crores or more in at least one year; Category-II requires continuous profit for 3 years plus a positive net worth', 'Category-I applies exclusively to private banks; Category-II applies exclusively to insurance companies', 'Category-I was created in 2009 to build Indian MNCs; Category-II was restricted to railways and atomic energy', 'B', 'Chapter 9 (Textbook p. 60) explains that Miniratna status was introduced in 2002 with two tiers: Miniratna Category-I PSUs must have earned profits continuously for the last three years with pre-tax profit of Rs. 30 crores or more in at least one of those three years; Miniratna Category-II PSUs must have made continuous profits for three years and maintain a positive net worth. Maharatna status came later in 2009.'),
    ('60000000-0009-4000-8000-000000000010'::uuid, 'economics-ch9-mcq', 'economics', 'Economics - Chapter 9: Economic Policy of India Since 1991 (MCQ Test)', 10, true, 10, 'Which statement accurately reflects the evolution of Foreign Direct Investment (FDI) limits and compulsory industrial licensing under India''s New Economic Policy as described in Chapter 9?', 'FDI started at 26% and was capped at 49%, while 18 industries still require mandatory industrial licensing', 'FDI was initially permitted up to 51% (later raised to 74% and 100% in specific industries), while compulsory licensing now applies to only four industries', 'FDI was allowed only in railways and atomic energy, while agro-based units require compulsory licensing', 'FDI was barred until 2002, when Maharatna companies were privatised', 'B', 'Chapter 9 (Textbook p. 57) details both shifts: Industrial Policy 1991 initially allowed FDI up to 51% in high-priority industries, later raising the ceiling to 74% and then 100% for specific sectors. Meanwhile, delicensing abolished licences for most businesses-leaving only 18 strategic industries initially, and currently only 4 (electronic aerospace & defence equipment, industrial explosives, hazardous chemicals/drugs/pharma, and cigarettes).')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- ECONOMICS Chapter 10: Economic Planning in India (economics-ch10-mcq)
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
  v.explanation,
  now() - interval '50 seconds'
from (
  values
    ('60000000-0010-4000-8000-000000000001'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Under the "Features of Economic Planning" in Chapter 10, how do "Targets" relate to "Objectives"?', 'Objectives are temporary five-year adjustments, whereas targets are permanent constitutional laws', 'Objectives are pre-determined broad goals, whereas a target is the concrete step fixed toward attaining those objectives', 'Targets are prepared by private corporations, whereas objectives are set by foreign banks', 'Objectives eliminate the need for any resource mobilisation or economic survey', 'B', 'Features 3 and 4 of Economic Planning (Textbook p. 64) state that planning rests on realistic, flexible pre-determined objectives, while priorities are fixed by sectoral importance and a "target" serves as the concrete measurable step toward attaining those objectives.'),
    ('60000000-0010-4000-8000-000000000002'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'How does NITI Aayog''s "Decentralized Planning" approach fundamentally differ from the planning process of the former Planning Commission?', 'NITI Aayog allocates funds to ministries only if states surrender local taxation powers', 'NITI Aayog restructures planning into a bottom-up model moving from village/local government level to the national level', 'NITI Aayog restricts state participation exclusively to annual National Development Council meetings', 'NITI Aayog removes Chief Ministers from national policy formulation', 'B', 'Function 3 of NITI Aayog (Textbook p. 67) highlights Decentralized Planning: restructuring the planning process into a bottom-up model starting from village-level local governments up to the central government. By contrast, the Planning Commission limited state roles mainly to the NDC and annual Plan meetings (Comparison Table, p. 68).'),
    ('60000000-0010-4000-8000-000000000003'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Which principle of NITI Aayog combines joint Centre-State governance with healthy rivalry among States to achieve time-bound development goals?', 'Deficit financing', 'Co-operative and Competitive Federalism', 'Plan Holiday flexibility', 'Centralized project approval', 'B', 'Chapter 10 (Textbook p. 67 & Glossary pp. 70-71) explains that NITI Aayog operationalises Co-operative Federalism (Centre, States, and local bodies sharing governance) alongside Competitive Federalism (States competing with one another and the Centre to accelerate national development).'),
    ('60000000-0010-4000-8000-000000000004'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'To fulfil the Service Delivery goals of the 12th Five Year Plan, a state transfers major welfare subsidies electronically into beneficiaries'' Aadhaar-linked bank accounts while expanding rural bank access to 90% of households. What primary benefit does this Direct Benefit Transfer mechanism provide?', 'It eliminates middlemen leakages in subsidy delivery and strengthens financial inclusion', 'It shifts agricultural production toward heavy industrial machinery', 'It replaces five-year plan periods with three-year rolling budgets', 'It doubles the number of ex-officio Union Ministers in NITI Aayog', 'A', 'Under Service Delivery targets of the 12th FYP (Textbook p. 66 & Glossary p. 71), providing banking access to 90% of households and shifting major subsidies to Aadhaar-linked Direct Benefit Transfer (DBT) aims directly to remove leakages in the delivery system and enhance financial inclusion.'),
    ('60000000-0010-4000-8000-000000000005'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Under one of NITI Aayog''s seven pillars, a focused development drive monitors lagging districts across Maharashtra and other states using Outcome Budgets and performance metrics to uplift nutrition, schooling, and basic infrastructure. Which pillar is being applied?', 'Global Entrepreneurship Summit 2017', 'Programme to transform identified Aspirational Districts', 'Appraisal Document of the 1st Five Year Plan', 'National Renewal Board compensation scheme', 'B', 'Chapter 10 (Textbook p. 66 & Glossary p. 70) lists "Launching of Programme to transform identified aspirational districts" as the 7th Pillar of NITI Aayog, targeting districts that have shown relatively lesser progress in key social indicators through data-driven monitoring and Outcome-Output Frameworks.'),
    ('60000000-0010-4000-8000-000000000006'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Which economist defined economic planning as "the making of major economic decisions such as what and how much to be produced, how, when and where it is to be produced... on the basis of a comprehensive survey of the economy as a whole"?', 'Mrs. Barbara Wooten', 'Dr. H. D. Dickinson', 'Prof. Ragnar Nurkse', 'Prof. Amartya Sen', 'B', 'Chapter 10 (Textbook p. 64) quotes two classic definitions: Dr. H. D. Dickinson defined economic planning as making major production and allocation decisions by a determinate authority based on a comprehensive survey of the economy, whereas Mrs. Barbara Wooten defined it concisely as "a conscious and deliberate choice of economic priorities by some public authority."'),
    ('60000000-0010-4000-8000-000000000007'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'When was the Resolution establishing NITI Aayog sanctioned, and when did its actual execution begin according to Chapter 10?', 'Sanctioned 15th March 1950; execution started 1st April 1951', 'Sanctioned 1st January 2015; actual execution started after completion of the 12th Five Year Plan in 2017', 'Sanctioned 16th February 2015; execution started during the Plan Holiday (1990-92)', 'Sanctioned 4th October 2017; execution started in January 2019', 'B', 'Chapter 10 (Textbook p. 66) notes that the Resolution of NITI Aayog was sanctioned on 1st January 2015 (with an amendment on 16th February 2015), but its actual execution commenced after the completion of the 12th Five Year Plan (which ended 31st March 2017 and was extended by 6 months to 4th October 2017 for ministerial appraisals).'),
    ('60000000-0010-4000-8000-000000000008'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Consider the following two statements based on Chapter 10:
Statement 1: In NITI Aayog''s organisational framework, both the Vice-Chairperson and the Secretary-rank Chief Executive Officer (CEO) are appointed by the Prime Minister.
Statement 2: Just like the former Planning Commission, NITI Aayog has full statutory powers to frame binding policies for States and tie fund allocation to project approval.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is accurate (Textbook p. 67): the Prime Minister serves as Chairperson and appoints the Vice-Chairperson as well as the CEO (Secretary rank) for a fixed tenure. Statement 2 is incorrect because the Comparison Table on p. 68 explicitly clarifies that unlike the Planning Commission, NITI Aayog is an advisory think-tank and does not have powers to frame policies.'),
    ('60000000-0010-4000-8000-000000000009'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'According to Table 10.1 ("Five Year Plans at a Glance", Chapter 10), which Five Year Plan experienced the widest shortfall between target and achieved growth rate, and which Five Year Plan immediately following 1991 exceeded its growth target?', '9th Plan had the widest shortfall; 10th Plan exceeded its target', '3rd Plan had the widest shortfall (2.7% achieved vs 5.6% target); 8th Plan exceeded its target (6.8% achieved vs 5.6% target)', '4th Plan had the widest shortfall; 11th Plan exceeded its target', '2nd Plan had the widest shortfall; 9th Plan exceeded its target', 'B', 'From Table 10.1 (Textbook p. 65), the 3rd Plan (1961-66) targeted 5.6% growth but achieved only 2.7%-a shortfall of 2.9 percentage points (larger than the 4th Plan''s 2.4-point gap). Following the 1990-92 Plan Holiday, the 8th Plan (1992-97, "To give dynamism to economy") targeted 5.6% and achieved 6.8%.'),
    ('60000000-0010-4000-8000-000000000010'::uuid, 'economics', 'economics-ch10-mcq', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 'Which set of numerical benchmarks accurately reflects the official targets of India''s 12th Five Year Plan (2012-2017) listed in Chapter 10?', 'Real GDP growth 8%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 9% of GDP, 50 million non-farm jobs', 'Real GDP growth 9%, Agriculture 5.0%, Manufacturing 12%, Infrastructure 6% of GDP, 30 million non-farm jobs', 'Real GDP growth 8%, Agriculture 3.0%, Manufacturing 8%, Infrastructure 12% of GDP, 70 million non-farm jobs', 'Real GDP growth 7.5%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 5% of GDP, 100 million non-farm jobs', 'A', 'Chapter 10 (Textbook pp. 65-66) specifies these exact 12th FYP targets: 8% real GDP growth, 4.0% agricultural growth, 10% manufacturing/industrial growth, creating 50 million new non-farm work opportunities, reducing poverty head-count ratio by 10%, and raising infrastructure investment to 9% of GDP alongside 2.1% total fertility rate.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '50 seconds'
from (
  values
    ('60000000-0010-4000-8000-000000000001'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 1, 'Under the "Features of Economic Planning" in Chapter 10, how do "Targets" relate to "Objectives"?', 'Objectives are temporary five-year adjustments, whereas targets are permanent constitutional laws', 'Objectives are pre-determined broad goals, whereas a target is the concrete step fixed toward attaining those objectives', 'Targets are prepared by private corporations, whereas objectives are set by foreign banks', 'Objectives eliminate the need for any resource mobilisation or economic survey', 'B', 'Features 3 and 4 of Economic Planning (Textbook p. 64) state that planning rests on realistic, flexible pre-determined objectives, while priorities are fixed by sectoral importance and a "target" serves as the concrete measurable step toward attaining those objectives.'),
    ('60000000-0010-4000-8000-000000000002'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 2, 'How does NITI Aayog''s "Decentralized Planning" approach fundamentally differ from the planning process of the former Planning Commission?', 'NITI Aayog allocates funds to ministries only if states surrender local taxation powers', 'NITI Aayog restructures planning into a bottom-up model moving from village/local government level to the national level', 'NITI Aayog restricts state participation exclusively to annual National Development Council meetings', 'NITI Aayog removes Chief Ministers from national policy formulation', 'B', 'Function 3 of NITI Aayog (Textbook p. 67) highlights Decentralized Planning: restructuring the planning process into a bottom-up model starting from village-level local governments up to the central government. By contrast, the Planning Commission limited state roles mainly to the NDC and annual Plan meetings (Comparison Table, p. 68).'),
    ('60000000-0010-4000-8000-000000000003'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 3, 'Which principle of NITI Aayog combines joint Centre-State governance with healthy rivalry among States to achieve time-bound development goals?', 'Deficit financing', 'Co-operative and Competitive Federalism', 'Plan Holiday flexibility', 'Centralized project approval', 'B', 'Chapter 10 (Textbook p. 67 & Glossary pp. 70-71) explains that NITI Aayog operationalises Co-operative Federalism (Centre, States, and local bodies sharing governance) alongside Competitive Federalism (States competing with one another and the Centre to accelerate national development).'),
    ('60000000-0010-4000-8000-000000000004'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 4, 'To fulfil the Service Delivery goals of the 12th Five Year Plan, a state transfers major welfare subsidies electronically into beneficiaries'' Aadhaar-linked bank accounts while expanding rural bank access to 90% of households. What primary benefit does this Direct Benefit Transfer mechanism provide?', 'It eliminates middlemen leakages in subsidy delivery and strengthens financial inclusion', 'It shifts agricultural production toward heavy industrial machinery', 'It replaces five-year plan periods with three-year rolling budgets', 'It doubles the number of ex-officio Union Ministers in NITI Aayog', 'A', 'Under Service Delivery targets of the 12th FYP (Textbook p. 66 & Glossary p. 71), providing banking access to 90% of households and shifting major subsidies to Aadhaar-linked Direct Benefit Transfer (DBT) aims directly to remove leakages in the delivery system and enhance financial inclusion.'),
    ('60000000-0010-4000-8000-000000000005'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 5, 'Under one of NITI Aayog''s seven pillars, a focused development drive monitors lagging districts across Maharashtra and other states using Outcome Budgets and performance metrics to uplift nutrition, schooling, and basic infrastructure. Which pillar is being applied?', 'Global Entrepreneurship Summit 2017', 'Programme to transform identified Aspirational Districts', 'Appraisal Document of the 1st Five Year Plan', 'National Renewal Board compensation scheme', 'B', 'Chapter 10 (Textbook p. 66 & Glossary p. 70) lists "Launching of Programme to transform identified aspirational districts" as the 7th Pillar of NITI Aayog, targeting districts that have shown relatively lesser progress in key social indicators through data-driven monitoring and Outcome-Output Frameworks.'),
    ('60000000-0010-4000-8000-000000000006'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 6, 'Which economist defined economic planning as "the making of major economic decisions such as what and how much to be produced, how, when and where it is to be produced... on the basis of a comprehensive survey of the economy as a whole"?', 'Mrs. Barbara Wooten', 'Dr. H. D. Dickinson', 'Prof. Ragnar Nurkse', 'Prof. Amartya Sen', 'B', 'Chapter 10 (Textbook p. 64) quotes two classic definitions: Dr. H. D. Dickinson defined economic planning as making major production and allocation decisions by a determinate authority based on a comprehensive survey of the economy, whereas Mrs. Barbara Wooten defined it concisely as "a conscious and deliberate choice of economic priorities by some public authority."'),
    ('60000000-0010-4000-8000-000000000007'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 7, 'When was the Resolution establishing NITI Aayog sanctioned, and when did its actual execution begin according to Chapter 10?', 'Sanctioned 15th March 1950; execution started 1st April 1951', 'Sanctioned 1st January 2015; actual execution started after completion of the 12th Five Year Plan in 2017', 'Sanctioned 16th February 2015; execution started during the Plan Holiday (1990-92)', 'Sanctioned 4th October 2017; execution started in January 2019', 'B', 'Chapter 10 (Textbook p. 66) notes that the Resolution of NITI Aayog was sanctioned on 1st January 2015 (with an amendment on 16th February 2015), but its actual execution commenced after the completion of the 12th Five Year Plan (which ended 31st March 2017 and was extended by 6 months to 4th October 2017 for ministerial appraisals).'),
    ('60000000-0010-4000-8000-000000000008'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 8, 'Consider the following two statements based on Chapter 10:
Statement 1: In NITI Aayog''s organisational framework, both the Vice-Chairperson and the Secretary-rank Chief Executive Officer (CEO) are appointed by the Prime Minister.
Statement 2: Just like the former Planning Commission, NITI Aayog has full statutory powers to frame binding policies for States and tie fund allocation to project approval.
Which of the above statements is/are correct?', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'A', 'Statement 1 is accurate (Textbook p. 67): the Prime Minister serves as Chairperson and appoints the Vice-Chairperson as well as the CEO (Secretary rank) for a fixed tenure. Statement 2 is incorrect because the Comparison Table on p. 68 explicitly clarifies that unlike the Planning Commission, NITI Aayog is an advisory think-tank and does not have powers to frame policies.'),
    ('60000000-0010-4000-8000-000000000009'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 9, 'According to Table 10.1 ("Five Year Plans at a Glance", Chapter 10), which Five Year Plan experienced the widest shortfall between target and achieved growth rate, and which Five Year Plan immediately following 1991 exceeded its growth target?', '9th Plan had the widest shortfall; 10th Plan exceeded its target', '3rd Plan had the widest shortfall (2.7% achieved vs 5.6% target); 8th Plan exceeded its target (6.8% achieved vs 5.6% target)', '4th Plan had the widest shortfall; 11th Plan exceeded its target', '2nd Plan had the widest shortfall; 9th Plan exceeded its target', 'B', 'From Table 10.1 (Textbook p. 65), the 3rd Plan (1961-66) targeted 5.6% growth but achieved only 2.7%-a shortfall of 2.9 percentage points (larger than the 4th Plan''s 2.4-point gap). Following the 1990-92 Plan Holiday, the 8th Plan (1992-97, "To give dynamism to economy") targeted 5.6% and achieved 6.8%.'),
    ('60000000-0010-4000-8000-000000000010'::uuid, 'economics-ch10-mcq', 'economics', 'Economics - Chapter 10: Economic Planning in India (MCQ Test)', 10, true, 10, 'Which set of numerical benchmarks accurately reflects the official targets of India''s 12th Five Year Plan (2012-2017) listed in Chapter 10?', 'Real GDP growth 8%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 9% of GDP, 50 million non-farm jobs', 'Real GDP growth 9%, Agriculture 5.0%, Manufacturing 12%, Infrastructure 6% of GDP, 30 million non-farm jobs', 'Real GDP growth 8%, Agriculture 3.0%, Manufacturing 8%, Infrastructure 12% of GDP, 70 million non-farm jobs', 'Real GDP growth 7.5%, Agriculture 4.0%, Manufacturing 10%, Infrastructure 5% of GDP, 100 million non-farm jobs', 'A', 'Chapter 10 (Textbook pp. 65-66) specifies these exact 12th FYP targets: 8% real GDP growth, 4.0% agricultural growth, 10% manufacturing/industrial growth, creating 50 million new non-farm work opportunities, reducing poverty head-count ratio by 10%, and raising infrastructure investment to 9% of GDP alongside 2.1% total fertility rate.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 7: Company Meetings - I (sp-ch7-mcq)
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
  v.explanation,
  now() - interval '60 seconds'
from (
  values
    ('70000000-0007-4000-8000-000000000001'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Why is it essential to arrange routine and non-controversial items before debatable items when drafting the Agenda of a company meeting?', 'So that the Registrar of Companies can waive the quorum requirement', 'So that routine business is completed smoothly before members lose time or patience on heated debates', 'Because Section 118 prohibits recording routine items after contentious resolutions', 'Because proxies are only permitted to speak during the final hour of a meeting', 'B', 'Chapter 7 (Textbook p. 106, Importance & Guidelines for Preparing Agenda) explains that routine and non-controversial items should always be placed first, with debatable matters kept last. This ensures essential routine business gets transacted efficiently before lengthy arguments consume the meeting time. The agenda is prepared by the Secretary in consultation with the Chairman.'),
    ('70000000-0007-4000-8000-000000000002'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'How does a "Draft Minutes Agenda" differ from a "Bare Statement Agenda" in secretarial practice?', 'A Draft Minutes Agenda includes space or pre-framed resolution wording ready for quick conversion into minutes, whereas a Bare Statement Agenda lists items briefly', 'A Draft Minutes Agenda is legally valid without the Chairman''s signature, whereas a Bare Statement Agenda must be filed with the MCA', 'A Bare Statement Agenda is meant solely for Board Meetings, whereas a Draft Minutes Agenda is barred from AGMs', 'A Draft Minutes Agenda replaces the statutory Notice under Section 101', 'A', 'Chapter 7 (Textbook p. 106, Types of Agenda) classifies agendas into two forms: Bare Statement Agenda and Draft Minutes Agenda. A Bare Statement Agenda briefly outlines items so members know what will be discussed, while a Draft Minutes Agenda provides detailed wording with space so the Secretary can easily convert it into official minutes after the meeting.'),
    ('70000000-0007-4000-8000-000000000003'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'What is the core legal consequence of an "Explanatory Statement" required under Section 102 of the Companies Act, 2013?', 'It explains every ordinary business item such as declaration of dividend and appointment of auditors', 'It discloses material facts and nature of concern/interest of directors or KMP for every item of Special Business', 'It allows an individual member to bypass the 48-hour deadline for depositing proxy forms', 'It converts an Ordinary Resolution into a Special Resolution automatically', 'B', 'As stated in Chapter 7 (Textbook p. 104, Contents of Notice), whenever Special Business is transacted at a General Meeting, an Explanatory Statement under Section 102 must accompany the notice. It sets out all material facts and any financial or other interest of directors, managers, or Key Managerial Personnel so shareholders can take an informed voting decision.'),
    ('70000000-0007-4000-8000-000000000004'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Meera is the Company Secretary of Kaveri Textiles Ltd., a public listed company with 3,400 members on its Register of Members. On the day of the Annual General Meeting, 12 members are personally present and 4 proxies have signed the attendance register. Can the Chairman legally commence the meeting?', 'Yes, because 12 members plus 4 proxies total 16 attendees, exceeding the threshold of 15', 'No, because for 1,001 to 5,000 members the minimum quorum is 15 members personally present, and proxies are excluded', 'Yes, because a public company only requires 5 members personally present regardless of total membership', 'No, because a company with over 3,000 members requires at least 30 members personally present', 'B', 'Under Section 103 of the Companies Act, 2013 (Chapter 7, Textbook p. 107), a public company having more than 1,000 but up to 5,000 members requires 15 members personally present as quorum. Proxies are NOT counted when determining quorum. Since only 12 members are personally present (short of 15), the meeting lacks quorum and cannot validly commence.'),
    ('70000000-0007-4000-8000-000000000005'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'During a heated debate at the General Meeting of Sahyadri Steel Ltd., a shareholder rises and interrupts the speaker, pointing out that the topic under discussion goes beyond the scope of the notice and violates the Articles of Association. Which procedural mechanism has this shareholder invoked, and whose decision settles it?', 'Substantive Motion; settled by a show of hands under Section 107', 'Closure Motion; settled by the Company Secretary', 'Point of Order; the Chairman''s ruling on it is final and binding', 'Previous Question Motion; settled by postal ballot', 'C', 'Chapter 7 (Textbook p. 110, Point of Order) states that any member can raise a Point of Order when an irregularity occurs-such as breach of rules, absence of quorum, misbehaviour, or improper scope of debate. Discussion on the main motion halts immediately while the Chairman decides the Point of Order, and the Chairman''s ruling is final and binding.'),
    ('70000000-0007-4000-8000-000000000006'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Under Section 105 of the Companies Act, 2013, how many days'' advance written notice must a member give to the company to inspect proxies lodged for a General Meeting?', 'At least 24 hours before the meeting', 'Not less than 3 days before the meeting', 'At least 7 clear days before the meeting', 'Not less than 14 days before the meeting', 'B', 'Chapter 7 (Textbook p. 108, Legal Provisions regarding Proxy) specifies that any member entitled to attend and vote can inspect proxy forms lodged with the company during business hours, starting 24 hours before the meeting until its conclusion, provided the member gives not less than 3 days'' notice in writing to the company.'),
    ('70000000-0007-4000-8000-000000000007'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Which tense must a Company Secretary strictly follow while drafting official Resolutions versus recording official Minutes of a meeting?', 'Past tense for Resolutions and Future tense for Minutes', 'Present tense for Resolutions and Past tense for Minutes', 'Future tense for both Resolutions and Minutes', 'Present tense for both Agenda and Minutes', 'B', 'Chapter 7 (Textbook p. 114, Distinction between Resolution and Minutes, and p. 115) explicitly contrasts their grammatical style: Resolutions express formal decisions taken at the meeting and are always written in the present tense, whereas Minutes record the actual proceedings that took place and are written in the past tense (while Agenda is in future tense).'),
    ('70000000-0007-4000-8000-000000000008'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Consider the following two statements regarding Special Notice under Section 115 of the Companies Act, 2013:
Statement 1: A mover must give at least 14 days'' notice of intention to move a Special Notice resolution to the company before the meeting.
Statement 2: Special Notice is required for removing a director before expiry of their term or appointing an auditor other than a retiring auditor.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Chapter 7 (Textbook p. 113, Special Notice u/s 115) lays down both rules accurately. A member intending to move such a resolution must give notice to the company at least 14 days prior to the meeting (and the company then notifies members at least 7 days before). It applies specifically to removing a director or replacing a retiring auditor.'),
    ('70000000-0007-4000-8000-000000000009'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Which of the following accurately captures the difference in effect when a "Previous Question" motion is carried versus when a "Previous Question" motion is lost?', 'If carried, the main motion is immediately voted upon; if lost, the main motion is dropped permanently', 'If carried, the main motion is dropped without being put to vote; if lost, the main motion is immediately put to vote without further debate', 'If carried, the meeting itself is adjourned sine die; if lost, the Chairman uses a casting vote', 'Whether carried or lost, it merely defers debate to the next Annual General Meeting', 'B', 'In Chapter 7 (Textbook p. 110, Formal Motions), the "Previous Question" motion is framed as "That the question be not now put" to stop discussion on an undesirable main motion. If this motion is carried, the main motion is dropped immediately; if it is lost (defeated), the main motion must be put to vote at once without further debate.'),
    ('70000000-0007-4000-8000-000000000010'::uuid, 'sp', 'sp-ch7-mcq', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 'Identify the incorrect pairing of statutory Sections and Secretarial Procedures from Chapter 7 of the Maharashtra Board Textbook:', 'Section 172(2) - Entitlement of Auditor, members, and legal representatives of deceased members to receive notice', 'Section 117 - Filing specified resolutions (such as MD appointment/re-appointment) with ROC within 30 days', 'Section 119 - Right of a member to inspect General Meeting Minute Books at the registered office', 'Section 104 - Mandatory electronic voting for all private companies with more than 2 directors', 'D', 'Chapter 7 (Textbook p. 107) links Section 104 to the appointment/election of the Chairman of a meeting, whereas electronic voting is governed by Section 108 (Textbook p. 111) and applies to prescribed listed/large companies, not all private companies with more than 2 directors. Sections 172(2), 117, and 119 are correctly paired with Notice recipients, Registration of Resolutions, and Inspection of Minutes.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '60 seconds'
from (
  values
    ('70000000-0007-4000-8000-000000000001'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 1, 'Why is it essential to arrange routine and non-controversial items before debatable items when drafting the Agenda of a company meeting?', 'So that the Registrar of Companies can waive the quorum requirement', 'So that routine business is completed smoothly before members lose time or patience on heated debates', 'Because Section 118 prohibits recording routine items after contentious resolutions', 'Because proxies are only permitted to speak during the final hour of a meeting', 'B', 'Chapter 7 (Textbook p. 106, Importance & Guidelines for Preparing Agenda) explains that routine and non-controversial items should always be placed first, with debatable matters kept last. This ensures essential routine business gets transacted efficiently before lengthy arguments consume the meeting time. The agenda is prepared by the Secretary in consultation with the Chairman.'),
    ('70000000-0007-4000-8000-000000000002'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 2, 'How does a "Draft Minutes Agenda" differ from a "Bare Statement Agenda" in secretarial practice?', 'A Draft Minutes Agenda includes space or pre-framed resolution wording ready for quick conversion into minutes, whereas a Bare Statement Agenda lists items briefly', 'A Draft Minutes Agenda is legally valid without the Chairman''s signature, whereas a Bare Statement Agenda must be filed with the MCA', 'A Bare Statement Agenda is meant solely for Board Meetings, whereas a Draft Minutes Agenda is barred from AGMs', 'A Draft Minutes Agenda replaces the statutory Notice under Section 101', 'A', 'Chapter 7 (Textbook p. 106, Types of Agenda) classifies agendas into two forms: Bare Statement Agenda and Draft Minutes Agenda. A Bare Statement Agenda briefly outlines items so members know what will be discussed, while a Draft Minutes Agenda provides detailed wording with space so the Secretary can easily convert it into official minutes after the meeting.'),
    ('70000000-0007-4000-8000-000000000003'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 3, 'What is the core legal consequence of an "Explanatory Statement" required under Section 102 of the Companies Act, 2013?', 'It explains every ordinary business item such as declaration of dividend and appointment of auditors', 'It discloses material facts and nature of concern/interest of directors or KMP for every item of Special Business', 'It allows an individual member to bypass the 48-hour deadline for depositing proxy forms', 'It converts an Ordinary Resolution into a Special Resolution automatically', 'B', 'As stated in Chapter 7 (Textbook p. 104, Contents of Notice), whenever Special Business is transacted at a General Meeting, an Explanatory Statement under Section 102 must accompany the notice. It sets out all material facts and any financial or other interest of directors, managers, or Key Managerial Personnel so shareholders can take an informed voting decision.'),
    ('70000000-0007-4000-8000-000000000004'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 4, 'Meera is the Company Secretary of Kaveri Textiles Ltd., a public listed company with 3,400 members on its Register of Members. On the day of the Annual General Meeting, 12 members are personally present and 4 proxies have signed the attendance register. Can the Chairman legally commence the meeting?', 'Yes, because 12 members plus 4 proxies total 16 attendees, exceeding the threshold of 15', 'No, because for 1,001 to 5,000 members the minimum quorum is 15 members personally present, and proxies are excluded', 'Yes, because a public company only requires 5 members personally present regardless of total membership', 'No, because a company with over 3,000 members requires at least 30 members personally present', 'B', 'Under Section 103 of the Companies Act, 2013 (Chapter 7, Textbook p. 107), a public company having more than 1,000 but up to 5,000 members requires 15 members personally present as quorum. Proxies are NOT counted when determining quorum. Since only 12 members are personally present (short of 15), the meeting lacks quorum and cannot validly commence.'),
    ('70000000-0007-4000-8000-000000000005'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 5, 'During a heated debate at the General Meeting of Sahyadri Steel Ltd., a shareholder rises and interrupts the speaker, pointing out that the topic under discussion goes beyond the scope of the notice and violates the Articles of Association. Which procedural mechanism has this shareholder invoked, and whose decision settles it?', 'Substantive Motion; settled by a show of hands under Section 107', 'Closure Motion; settled by the Company Secretary', 'Point of Order; the Chairman''s ruling on it is final and binding', 'Previous Question Motion; settled by postal ballot', 'C', 'Chapter 7 (Textbook p. 110, Point of Order) states that any member can raise a Point of Order when an irregularity occurs-such as breach of rules, absence of quorum, misbehaviour, or improper scope of debate. Discussion on the main motion halts immediately while the Chairman decides the Point of Order, and the Chairman''s ruling is final and binding.'),
    ('70000000-0007-4000-8000-000000000006'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 6, 'Under Section 105 of the Companies Act, 2013, how many days'' advance written notice must a member give to the company to inspect proxies lodged for a General Meeting?', 'At least 24 hours before the meeting', 'Not less than 3 days before the meeting', 'At least 7 clear days before the meeting', 'Not less than 14 days before the meeting', 'B', 'Chapter 7 (Textbook p. 108, Legal Provisions regarding Proxy) specifies that any member entitled to attend and vote can inspect proxy forms lodged with the company during business hours, starting 24 hours before the meeting until its conclusion, provided the member gives not less than 3 days'' notice in writing to the company.'),
    ('70000000-0007-4000-8000-000000000007'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 7, 'Which tense must a Company Secretary strictly follow while drafting official Resolutions versus recording official Minutes of a meeting?', 'Past tense for Resolutions and Future tense for Minutes', 'Present tense for Resolutions and Past tense for Minutes', 'Future tense for both Resolutions and Minutes', 'Present tense for both Agenda and Minutes', 'B', 'Chapter 7 (Textbook p. 114, Distinction between Resolution and Minutes, and p. 115) explicitly contrasts their grammatical style: Resolutions express formal decisions taken at the meeting and are always written in the present tense, whereas Minutes record the actual proceedings that took place and are written in the past tense (while Agenda is in future tense).'),
    ('70000000-0007-4000-8000-000000000008'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 8, 'Consider the following two statements regarding Special Notice under Section 115 of the Companies Act, 2013:
Statement 1: A mover must give at least 14 days'' notice of intention to move a Special Notice resolution to the company before the meeting.
Statement 2: Special Notice is required for removing a director before expiry of their term or appointing an auditor other than a retiring auditor.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Chapter 7 (Textbook p. 113, Special Notice u/s 115) lays down both rules accurately. A member intending to move such a resolution must give notice to the company at least 14 days prior to the meeting (and the company then notifies members at least 7 days before). It applies specifically to removing a director or replacing a retiring auditor.'),
    ('70000000-0007-4000-8000-000000000009'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 9, 'Which of the following accurately captures the difference in effect when a "Previous Question" motion is carried versus when a "Previous Question" motion is lost?', 'If carried, the main motion is immediately voted upon; if lost, the main motion is dropped permanently', 'If carried, the main motion is dropped without being put to vote; if lost, the main motion is immediately put to vote without further debate', 'If carried, the meeting itself is adjourned sine die; if lost, the Chairman uses a casting vote', 'Whether carried or lost, it merely defers debate to the next Annual General Meeting', 'B', 'In Chapter 7 (Textbook p. 110, Formal Motions), the "Previous Question" motion is framed as "That the question be not now put" to stop discussion on an undesirable main motion. If this motion is carried, the main motion is dropped immediately; if it is lost (defeated), the main motion must be put to vote at once without further debate.'),
    ('70000000-0007-4000-8000-000000000010'::uuid, 'sp-ch7-mcq', 'sp', 'SP - Chapter 7: Company Meetings - I (MCQ Test)', 10, true, 10, 'Identify the incorrect pairing of statutory Sections and Secretarial Procedures from Chapter 7 of the Maharashtra Board Textbook:', 'Section 172(2) - Entitlement of Auditor, members, and legal representatives of deceased members to receive notice', 'Section 117 - Filing specified resolutions (such as MD appointment/re-appointment) with ROC within 30 days', 'Section 119 - Right of a member to inspect General Meeting Minute Books at the registered office', 'Section 104 - Mandatory electronic voting for all private companies with more than 2 directors', 'D', 'Chapter 7 (Textbook p. 107) links Section 104 to the appointment/election of the Chairman of a meeting, whereas electronic voting is governed by Section 108 (Textbook p. 111) and applies to prescribed listed/large companies, not all private companies with more than 2 directors. Sections 172(2), 117, and 119 are correctly paired with Notice recipients, Registration of Resolutions, and Inspection of Minutes.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 8: Company Meetings - II (sp-ch8-mcq)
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
  v.explanation,
  now() - interval '70 seconds'
from (
  values
    ('70000000-0008-4000-8000-000000000001'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Why does Section 48 of the Companies Act, 2013 provide for convening a separate "Class Meeting" of shareholders?', 'To approve the routine annual dividend declared on equity shares every year', 'To obtain the consent of a specific class of shareholders (such as preference shareholders) when the company proposes to vary their attached rights', 'To audit the quarterly financial statements before Board approval', 'To exempt a One Person Company from holding its first Board Meeting', 'B', 'Chapter 8 (Textbook p. 124, Class Meeting) explains that a Class Meeting is a meeting of a particular class of shareholders (for example, Preference Shareholders) called under Section 48 whenever the company wants to alter or modify the special rights attached to that class. Approval requires passing a Special Resolution at that Class Meeting.'),
    ('70000000-0008-4000-8000-000000000002'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Which statutory principle governs how "interested directors" and fractional numbers are treated while computing Quorum for a Board Meeting under Section 174?', 'Interested directors are counted in quorum, and any fraction is rounded down to the nearest whole number', 'Interested directors are excluded from quorum for that item, and any fraction (such as 1/3 of 4 = 1.33) is rounded up as one', 'Interested directors enjoy a double vote to ensure quorum is always complete', 'Quorum for a Board Meeting is fixed at 5 directors regardless of Board strength', 'B', 'Chapter 8 (Textbook p. 127, Quorum for Board Meeting) states that quorum is 1/3rd of the total strength of the Board or 2 directors, whichever is higher, with any fraction rounded off as one. Crucially, directors who are personally interested in a contract or arrangement to be discussed are excluded when calculating quorum for that matter.'),
    ('70000000-0008-4000-8000-000000000003'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Which of the following entities is completely exempted from the statutory requirement of holding an Annual General Meeting (AGM) under Section 96?', 'A Public Limited Company', 'A One Person Company (OPC)', 'A Listed Manufacturing Company', 'A Government-owned Public Company', 'B', 'As stated in Chapter 8 (Textbook p. 122, Legal Provisions regarding AGM), every company-whether public or private-must hold an Annual General Meeting every year EXCEPT a One Person Company (OPC). Since an OPC has only one member, resolutions are entered in the minute book and signed rather than holding a physical AGM.'),
    ('70000000-0008-4000-8000-000000000004'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Shareholders holding 14% of the paid-up equity voting capital of Konkan Shipping Ltd. submit a valid written requisition on 1st June demanding an Extra-Ordinary General Meeting (EOGM) to remove a non-performing director. If the Board of Directors fails to proceed with calling the EOGM within the statutory window, what remedy is available to the requisitionists under Section 100?', 'They must wait until the next scheduled Annual General Meeting without taking action', 'They may themselves call and hold the EOGM within 3 months from the date of deposit of the requisition, and the company must reimburse their reasonable expenses', 'They can convert their shares into preference shares and hold a Creditors Meeting', 'They must petition the Reserve Bank of India to appoint a new Company Secretary', 'B', 'Under Section 100 (Chapter 8, Textbook p. 124, EOGM on Requisition of Members), members holding at least 1/10th (10%) of paid-up voting capital can requisition an EOGM, which the Board must call within 21 days and hold within 45 days. If the Board fails to do so, the requisitionists can hold the EOGM themselves within 3 months of depositing the requisition at the company''s expense.'),
    ('70000000-0008-4000-8000-000000000005'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Narmada Software (OPC) Pvt. Ltd. was incorporated on 10th January. How must this One Person Company comply with Board Meeting frequency rules under Section 173 after holding its first Board Meeting?', 'Hold at least 4 Board Meetings every year with a gap not exceeding 120 days', 'Hold at least 1 Board Meeting in each half of the calendar year with a minimum gap of 90 days between the two meetings', 'Hold only 1 Board Meeting in five years since an OPC is exempt from AGMs', 'Hold Board Meetings only when requisitioned by debenture holders', 'B', 'Chapter 8 (Textbook p. 126, Frequency of Board Meetings) specifies a relaxed rule for One Person Companies (OPC), Small Companies, and Dormant Companies: after the first Board Meeting (within 30 days of incorporation), they need to hold at least one Board Meeting in each half of a calendar year, and the gap between two meetings must not be less than 90 days.'),
    ('70000000-0008-4000-8000-000000000006'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Within how many days of the date of incorporation must a newly formed company hold its very first Board Meeting under Section 173(1)?', 'Within 15 days', 'Within 30 days', 'Within 60 days', 'Within 9 months', 'B', 'Chapter 8 (Textbook p. 126, First Board Meeting) clearly mandates that every company must hold its first Board Meeting within 30 days of the date of its incorporation. Subsequent regular companies must hold at least 4 Board Meetings every year with not more than 120 days between two consecutive meetings.'),
    ('70000000-0008-4000-8000-000000000007'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'What is the statutory penalty imposed on an officer of the company whose duty it is to give at least 7 days'' notice of a Board Meeting under Section 173(3), if that officer defaults?', 'Fine of Rs. 5,000', 'Fine of Rs. 10,000', 'Penalty of Rs. 25,000', 'Fine of Rs. 1,00,000 plus Rs. 5,000 per day', 'C', 'Chapter 8 (Textbook p. 127, Notice of Board Meeting u/s 173(3)) states that at least 7 days'' written notice must be given to every director at their registered address, and every officer whose duty it is to give notice and fails to do so is liable to a penalty of Rs. 25,000. (Rs. 1,00,000 plus Rs. 5,000/day applies to AGM default under Section 99, p. 123).'),
    ('70000000-0008-4000-8000-000000000008'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Read the following two statements regarding Annual General Meeting (AGM) timing and extensions:
Statement 1: The First AGM must be held within 9 months from the closing of the first financial year, and the Registrar of Companies (ROC) cannot grant any extension for the First AGM.
Statement 2: Every AGM must be called during business hours (9 a.m. to 6 p.m.) on a day that is not a National Holiday declared by the Central Government.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Section 96 rules in Chapter 8 (Textbook pp. 122-123). The First AGM must occur within 9 months of the first financial year closing with zero ROC extension power (though subsequent AGMs within 6 months may be extended up to 3 months by ROC). AGMs must also take place between 9:00 a.m. and 6:00 p.m. on any day except a National Holiday.'),
    ('70000000-0008-4000-8000-000000000009'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'When an Annual General Meeting lacks quorum and stands adjourned automatically under Section 103, when and where does the adjourned AGM convene if the Board does not specify otherwise?', 'Immediately on the following morning at 9:00 a.m. in any metro city chosen by the Secretary', 'On the same day in the next week at the same time and place, and if that day is a National Holiday, on the next succeeding non-holiday day', 'After 45 days at the office of the Registrar of Companies', 'It stands permanently cancelled and the company must skip that year''s AGM', 'B', 'Chapter 8 (Textbook p. 123, Adjournment for want of quorum / Section 103) states that if quorum is absent within half an hour, the meeting stands adjourned to the same day in the next week at the same time and place (or as determined by the Board). If the adjourned date falls on a National Holiday, it shifts to the next succeeding day that is not a National Holiday.'),
    ('70000000-0008-4000-8000-000000000010'::uuid, 'sp', 'sp-ch8-mcq', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 'Which of the following combinations of Duties of a Company Secretary regarding an AGM is placed in the correct chronological stage (Before, During, or After the AGM)?', 'Before AGM: Issuing dividend warrants | During AGM: Publishing notice in newspaper | After AGM: Assisting Chairman with speech', 'Before AGM: Fixing BM to approve Annual Report & sending AGM notice | During AGM: Noting quorum & reading notice | After AGM: Filing documents with ROC & sending minutes to absent directors/dispatching dividend warrants', 'Before AGM: Implementing resolutions | During AGM: Preparing Balance Sheet | After AGM: Drafting the Chairman''s speech', 'Before AGM: Disbursing final dividend | During AGM: Filing Form MGT-7 with ROC | After AGM: Printing Notice & Agenda', 'B', 'Chapter 8 (Textbook pp. 128-129, Functions of Secretary regarding AGM) organizes secretarial duties strictly into three stages: Before (fixing BM, printing Annual Report, issuing 21-day notice, preparing Chairman''s speech), During (checking attendance/quorum, reading notice, noting proceedings), and After (drafting minutes, implementing resolutions, dispatching dividend warrants, filing statutory returns/resolutions with ROC).')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '70 seconds'
from (
  values
    ('70000000-0008-4000-8000-000000000001'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 1, 'Why does Section 48 of the Companies Act, 2013 provide for convening a separate "Class Meeting" of shareholders?', 'To approve the routine annual dividend declared on equity shares every year', 'To obtain the consent of a specific class of shareholders (such as preference shareholders) when the company proposes to vary their attached rights', 'To audit the quarterly financial statements before Board approval', 'To exempt a One Person Company from holding its first Board Meeting', 'B', 'Chapter 8 (Textbook p. 124, Class Meeting) explains that a Class Meeting is a meeting of a particular class of shareholders (for example, Preference Shareholders) called under Section 48 whenever the company wants to alter or modify the special rights attached to that class. Approval requires passing a Special Resolution at that Class Meeting.'),
    ('70000000-0008-4000-8000-000000000002'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 2, 'Which statutory principle governs how "interested directors" and fractional numbers are treated while computing Quorum for a Board Meeting under Section 174?', 'Interested directors are counted in quorum, and any fraction is rounded down to the nearest whole number', 'Interested directors are excluded from quorum for that item, and any fraction (such as 1/3 of 4 = 1.33) is rounded up as one', 'Interested directors enjoy a double vote to ensure quorum is always complete', 'Quorum for a Board Meeting is fixed at 5 directors regardless of Board strength', 'B', 'Chapter 8 (Textbook p. 127, Quorum for Board Meeting) states that quorum is 1/3rd of the total strength of the Board or 2 directors, whichever is higher, with any fraction rounded off as one. Crucially, directors who are personally interested in a contract or arrangement to be discussed are excluded when calculating quorum for that matter.'),
    ('70000000-0008-4000-8000-000000000003'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 3, 'Which of the following entities is completely exempted from the statutory requirement of holding an Annual General Meeting (AGM) under Section 96?', 'A Public Limited Company', 'A One Person Company (OPC)', 'A Listed Manufacturing Company', 'A Government-owned Public Company', 'B', 'As stated in Chapter 8 (Textbook p. 122, Legal Provisions regarding AGM), every company-whether public or private-must hold an Annual General Meeting every year EXCEPT a One Person Company (OPC). Since an OPC has only one member, resolutions are entered in the minute book and signed rather than holding a physical AGM.'),
    ('70000000-0008-4000-8000-000000000004'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 4, 'Shareholders holding 14% of the paid-up equity voting capital of Konkan Shipping Ltd. submit a valid written requisition on 1st June demanding an Extra-Ordinary General Meeting (EOGM) to remove a non-performing director. If the Board of Directors fails to proceed with calling the EOGM within the statutory window, what remedy is available to the requisitionists under Section 100?', 'They must wait until the next scheduled Annual General Meeting without taking action', 'They may themselves call and hold the EOGM within 3 months from the date of deposit of the requisition, and the company must reimburse their reasonable expenses', 'They can convert their shares into preference shares and hold a Creditors Meeting', 'They must petition the Reserve Bank of India to appoint a new Company Secretary', 'B', 'Under Section 100 (Chapter 8, Textbook p. 124, EOGM on Requisition of Members), members holding at least 1/10th (10%) of paid-up voting capital can requisition an EOGM, which the Board must call within 21 days and hold within 45 days. If the Board fails to do so, the requisitionists can hold the EOGM themselves within 3 months of depositing the requisition at the company''s expense.'),
    ('70000000-0008-4000-8000-000000000005'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 5, 'Narmada Software (OPC) Pvt. Ltd. was incorporated on 10th January. How must this One Person Company comply with Board Meeting frequency rules under Section 173 after holding its first Board Meeting?', 'Hold at least 4 Board Meetings every year with a gap not exceeding 120 days', 'Hold at least 1 Board Meeting in each half of the calendar year with a minimum gap of 90 days between the two meetings', 'Hold only 1 Board Meeting in five years since an OPC is exempt from AGMs', 'Hold Board Meetings only when requisitioned by debenture holders', 'B', 'Chapter 8 (Textbook p. 126, Frequency of Board Meetings) specifies a relaxed rule for One Person Companies (OPC), Small Companies, and Dormant Companies: after the first Board Meeting (within 30 days of incorporation), they need to hold at least one Board Meeting in each half of a calendar year, and the gap between two meetings must not be less than 90 days.'),
    ('70000000-0008-4000-8000-000000000006'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 6, 'Within how many days of the date of incorporation must a newly formed company hold its very first Board Meeting under Section 173(1)?', 'Within 15 days', 'Within 30 days', 'Within 60 days', 'Within 9 months', 'B', 'Chapter 8 (Textbook p. 126, First Board Meeting) clearly mandates that every company must hold its first Board Meeting within 30 days of the date of its incorporation. Subsequent regular companies must hold at least 4 Board Meetings every year with not more than 120 days between two consecutive meetings.'),
    ('70000000-0008-4000-8000-000000000007'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 7, 'What is the statutory penalty imposed on an officer of the company whose duty it is to give at least 7 days'' notice of a Board Meeting under Section 173(3), if that officer defaults?', 'Fine of Rs. 5,000', 'Fine of Rs. 10,000', 'Penalty of Rs. 25,000', 'Fine of Rs. 1,00,000 plus Rs. 5,000 per day', 'C', 'Chapter 8 (Textbook p. 127, Notice of Board Meeting u/s 173(3)) states that at least 7 days'' written notice must be given to every director at their registered address, and every officer whose duty it is to give notice and fails to do so is liable to a penalty of Rs. 25,000. (Rs. 1,00,000 plus Rs. 5,000/day applies to AGM default under Section 99, p. 123).'),
    ('70000000-0008-4000-8000-000000000008'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 8, 'Read the following two statements regarding Annual General Meeting (AGM) timing and extensions:
Statement 1: The First AGM must be held within 9 months from the closing of the first financial year, and the Registrar of Companies (ROC) cannot grant any extension for the First AGM.
Statement 2: Every AGM must be called during business hours (9 a.m. to 6 p.m.) on a day that is not a National Holiday declared by the Central Government.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Section 96 rules in Chapter 8 (Textbook pp. 122-123). The First AGM must occur within 9 months of the first financial year closing with zero ROC extension power (though subsequent AGMs within 6 months may be extended up to 3 months by ROC). AGMs must also take place between 9:00 a.m. and 6:00 p.m. on any day except a National Holiday.'),
    ('70000000-0008-4000-8000-000000000009'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 9, 'When an Annual General Meeting lacks quorum and stands adjourned automatically under Section 103, when and where does the adjourned AGM convene if the Board does not specify otherwise?', 'Immediately on the following morning at 9:00 a.m. in any metro city chosen by the Secretary', 'On the same day in the next week at the same time and place, and if that day is a National Holiday, on the next succeeding non-holiday day', 'After 45 days at the office of the Registrar of Companies', 'It stands permanently cancelled and the company must skip that year''s AGM', 'B', 'Chapter 8 (Textbook p. 123, Adjournment for want of quorum / Section 103) states that if quorum is absent within half an hour, the meeting stands adjourned to the same day in the next week at the same time and place (or as determined by the Board). If the adjourned date falls on a National Holiday, it shifts to the next succeeding day that is not a National Holiday.'),
    ('70000000-0008-4000-8000-000000000010'::uuid, 'sp-ch8-mcq', 'sp', 'SP - Chapter 8: Company Meetings - II (MCQ Test)', 10, true, 10, 'Which of the following combinations of Duties of a Company Secretary regarding an AGM is placed in the correct chronological stage (Before, During, or After the AGM)?', 'Before AGM: Issuing dividend warrants | During AGM: Publishing notice in newspaper | After AGM: Assisting Chairman with speech', 'Before AGM: Fixing BM to approve Annual Report & sending AGM notice | During AGM: Noting quorum & reading notice | After AGM: Filing documents with ROC & sending minutes to absent directors/dispatching dividend warrants', 'Before AGM: Implementing resolutions | During AGM: Preparing Balance Sheet | After AGM: Drafting the Chairman''s speech', 'Before AGM: Disbursing final dividend | During AGM: Filing Form MGT-7 with ROC | After AGM: Printing Notice & Agenda', 'B', 'Chapter 8 (Textbook pp. 128-129, Functions of Secretary regarding AGM) organizes secretarial duties strictly into three stages: Before (fixing BM, printing Annual Report, issuing 21-day notice, preparing Chairman''s speech), During (checking attendance/quorum, reading notice, noting proceedings), and After (drafting minutes, implementing resolutions, dispatching dividend warrants, filing statutory returns/resolutions with ROC).')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 9: Business Communication Skills of Secretary (sp-ch9-mcq)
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
  v.explanation,
  now() - interval '80 seconds'
from (
  values
    ('70000000-0009-4000-8000-000000000001'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'Why is "Clarity" often called the soul of a business letter by business communication authorities in Chapter 9?', 'Because clear, simple language free from double meanings ensures the reader understands the exact message without confusion', 'Because it requires printing the letter on coloured glossy paper with four-inch margins', 'Because clarity allows a Secretary to omit the Inside Address and Date', 'Because it replaces the need for the Chairman''s signature on company minutes', 'A', 'Chapter 9 (Textbook p. 142, Essentials of a Good Business Letter) emphasizes that Clarity is the soul of a business letter. The writer must avoid technical jargon, vague phrases, double meanings, and confusing short forms so the message is conveyed plainly, accurately, and without any room for misunderstanding.'),
    ('70000000-0009-4000-8000-000000000002'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'What does adopting the "You attitude" (Consideration) mean when a Company Secretary drafts correspondence with shareholders or banks?', 'Addressing the recipient informally by their first name in statutory notices', 'Writing from the reader''s perspective and giving due importance to the reader''s interest, convenience, and problems rather than "I" or "We"', 'Repeating the word "You" at the end of every sentence regardless of tone', 'Replacing the Complimentary Close with a Postscript (P.S.)', 'B', 'Chapter 9 (Textbook p. 143, Consideration) explains that Consideration means showing respect for the reader''s viewpoint-often termed the "You attitude". Instead of focusing selfishly on the writer''s company ("I" or "We"), the Secretary frames the message keeping the recipient''s needs, benefits, and problems at the centre.'),
    ('70000000-0009-4000-8000-000000000003'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'According to Chapter 9, how does "Silence" function within Non-verbal Communication?', 'Silence is strictly excluded from communication because no spoken words are used', 'Silence acts as a non-verbal cue capable of expressing agreement, disapproval, hesitation, or respect depending on context', 'Silence is classified as an external electronic communication medium', 'Silence serves as permanent documentary evidence in a Court of Law', 'B', 'Chapter 9 (Textbook p. 135, Non-verbal Communication) explicitly lists silence alongside body language, facial expressions, eye contact, gestures, and signs as forms of non-verbal communication. Even without spoken or written words, strategic silence communicates clear attitudes such as consent, caution, or displeasure during meetings.'),
    ('70000000-0009-4000-8000-000000000004'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'While typing an urgent letter to the bank for Zenith Auto Ltd., an assistant forgets to mention that the cheque leaves were enclosed and adds "P.S. Please find 2 cancelled cheques enclosed" below the signature without initials. Which business correspondence rule from Chapter 9 has been violated?', 'Postscript (P.S.) is strictly prohibited even on non-urgent letters', 'Postscript should be avoided in formal letters if possible, and if unavoidable, it must be initialed by the signatory-moreover enclosures belong in the Encl. section', 'Postscript must always be written above the Salutation on the left margin', 'A Postscript automatically cancels the Reference Number and CIN printed on the Heading', 'B', 'Chapter 9 (Textbook p. 142, Additional Parts of a Business Letter) advises avoiding Postscript (P.S.) because it reflects poor planning and carelessness. If an important late point must be added via P.S., the person signing the letter must place their initials next to it; and attachments should be serially listed under "Encl.".'),
    ('70000000-0009-4000-8000-000000000005'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'An administrative clerk prints an official company letter on standard A-4 white paper with 0.5-inch margins, folds it randomly into five creases, and stuffs it into an opaque envelope. How should the Secretary instruct the clerk to revise the physical appearance as per Chapter 9?', 'Switch to A-5 yellow paper with 3-inch margins and 1 fold', 'Maintain balanced 1.5-inch margins on all four sides of A-4 white paper, fold neatly in 2 to 3 folds, and use a window envelope matching the inside address', 'Keep 0.5-inch margins so the Reference Number can fit next to the Complimentary Close', 'Print double-sided with zero paragraph spacing to reduce paper cost', 'B', 'Chapter 9 (Textbook p. 143, Physical Appearance of Business Letter) outlines standard professional norms: use clean A-4 white paper, leave roughly 1.5-inch margins on all four sides (top, bottom, left, right) for balanced framing, fold the letter carefully into 2 or 3 neat folds, and prefer window envelopes so the inside address shows cleanly.'),
    ('70000000-0009-4000-8000-000000000006'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'In a Company Secretary''s business letter layout, what does the Reference Number format "91/p/2019" placed on the left side below the Heading signify?', 'Pin code / Postal zone / Century', 'Letter Serial Number / Department / Year', 'Page count / Proxy count / Year', 'Corporate Identification Number (CIN) / Director DIN / Year', 'B', 'Chapter 9 (Textbook p. 140, Reference Number) illustrates a typical reference number such as "91/p/2019" positioned on the left margin below the heading. Here "91" denotes the outgoing letter serial number, "p" denotes the originating department (e.g., personnel/secretarial), and "2019" denotes the year-making future filing and tracing effortless.'),
    ('70000000-0009-4000-8000-000000000007'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'In the "Minutes" written by a Company Secretary after a company meeting, whose signatures authenticate the recorded proceedings as per Chapter 9?', 'Only the Company Secretary''s signature is needed', 'Signed by the Chairman and counter-signed by the Secretary', 'Signed by the Statutory Auditor and the Chief Financial Officer', 'Signed by any two minority shareholders present at the meeting', 'B', 'Chapter 9 (Textbook p. 144, Minutes) states that minutes are written by the Secretary after the meeting, kept in a separate Minute Book, and serve as authentic legal evidence of decisions taken. They must be signed by the Chairman of the meeting and counter-signed by the Secretary.'),
    ('70000000-0009-4000-8000-000000000008'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'Evaluate the following two statements based on Chapter 9:
Statement 1: The Heading of every official business letter issued by an Indian company must include its Corporate Identification Number (CIN) along with registered office and contact details.
Statement 2: While addressing a partnership firm in the Inside Address, the courtesy title "Messer" or "M/s" is used before the firm''s name.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements are factual highlights from Chapter 9 (Textbook pp. 139-140). Under Layout of a Business Letter, the Heading (letterhead) carries the company''s name, registered office, email/website, and statutory Corporate Identification Number (CIN). For Inside Address courtesy titles, "Shri/Smt." applies to individuals while "Messer" ("M/s") is used for partnership firms.'),
    ('70000000-0009-4000-8000-000000000009'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'Which pair correctly links the bottom-left "Identification Initials" and the bottom-right "Signature" section of a formal business letter?', 'Identification Initials show the Chairman and Auditor; Signature makes only the Typist legally responsible', 'Identification Initials show the Dictator and Typist of the letter; Signature identifies the authorised person who bears legal responsibility for its contents', 'Identification Initials show the CIN and TAN; Signature is optional when a company stamp is affixed', 'Identification Initials list the Enclosures; Signature must match the American date format', 'B', 'Chapter 9 (Textbook pp. 141-142) explains both sections distinctly: the Signature (placed below the complimentary close on the right) authenticates the letter and makes the signing officer responsible for its contents. Identification Initials (placed at the bottom left below Encl./C.C.) record the initials of the person who dictated the letter and the typist who typed it.'),
    ('70000000-0009-4000-8000-000000000010'::uuid, 'sp', 'sp-ch9-mcq', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 'Suppose a company wishes to evaluate a proposed factory site in another district before taking a final expansion decision. How does Chapter 9 classify the written report prepared by the Secretary or committee on this site inspection?', 'A Statutory Report mandated annually by Section 96', 'A Non-Statutory Report prepared for internal managerial decision-making', 'A Bare Statement Agenda filed with the SEBI', 'A Secretarial Audit Report under Section 204', 'B', 'Chapter 9 (Textbook p. 144, Reports) distinguishes between Statutory Reports (mandated under the Companies Act, e.g., Annual Report, Auditors'' Report) and Non-Statutory Reports (prepared voluntarily or on Board instructions for internal planning-specifically citing a report on suitability of a site for opening a new branch/plant).')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '80 seconds'
from (
  values
    ('70000000-0009-4000-8000-000000000001'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 1, 'Why is "Clarity" often called the soul of a business letter by business communication authorities in Chapter 9?', 'Because clear, simple language free from double meanings ensures the reader understands the exact message without confusion', 'Because it requires printing the letter on coloured glossy paper with four-inch margins', 'Because clarity allows a Secretary to omit the Inside Address and Date', 'Because it replaces the need for the Chairman''s signature on company minutes', 'A', 'Chapter 9 (Textbook p. 142, Essentials of a Good Business Letter) emphasizes that Clarity is the soul of a business letter. The writer must avoid technical jargon, vague phrases, double meanings, and confusing short forms so the message is conveyed plainly, accurately, and without any room for misunderstanding.'),
    ('70000000-0009-4000-8000-000000000002'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 2, 'What does adopting the "You attitude" (Consideration) mean when a Company Secretary drafts correspondence with shareholders or banks?', 'Addressing the recipient informally by their first name in statutory notices', 'Writing from the reader''s perspective and giving due importance to the reader''s interest, convenience, and problems rather than "I" or "We"', 'Repeating the word "You" at the end of every sentence regardless of tone', 'Replacing the Complimentary Close with a Postscript (P.S.)', 'B', 'Chapter 9 (Textbook p. 143, Consideration) explains that Consideration means showing respect for the reader''s viewpoint-often termed the "You attitude". Instead of focusing selfishly on the writer''s company ("I" or "We"), the Secretary frames the message keeping the recipient''s needs, benefits, and problems at the centre.'),
    ('70000000-0009-4000-8000-000000000003'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 3, 'According to Chapter 9, how does "Silence" function within Non-verbal Communication?', 'Silence is strictly excluded from communication because no spoken words are used', 'Silence acts as a non-verbal cue capable of expressing agreement, disapproval, hesitation, or respect depending on context', 'Silence is classified as an external electronic communication medium', 'Silence serves as permanent documentary evidence in a Court of Law', 'B', 'Chapter 9 (Textbook p. 135, Non-verbal Communication) explicitly lists silence alongside body language, facial expressions, eye contact, gestures, and signs as forms of non-verbal communication. Even without spoken or written words, strategic silence communicates clear attitudes such as consent, caution, or displeasure during meetings.'),
    ('70000000-0009-4000-8000-000000000004'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 4, 'While typing an urgent letter to the bank for Zenith Auto Ltd., an assistant forgets to mention that the cheque leaves were enclosed and adds "P.S. Please find 2 cancelled cheques enclosed" below the signature without initials. Which business correspondence rule from Chapter 9 has been violated?', 'Postscript (P.S.) is strictly prohibited even on non-urgent letters', 'Postscript should be avoided in formal letters if possible, and if unavoidable, it must be initialed by the signatory-moreover enclosures belong in the Encl. section', 'Postscript must always be written above the Salutation on the left margin', 'A Postscript automatically cancels the Reference Number and CIN printed on the Heading', 'B', 'Chapter 9 (Textbook p. 142, Additional Parts of a Business Letter) advises avoiding Postscript (P.S.) because it reflects poor planning and carelessness. If an important late point must be added via P.S., the person signing the letter must place their initials next to it; and attachments should be serially listed under "Encl.".'),
    ('70000000-0009-4000-8000-000000000005'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 5, 'An administrative clerk prints an official company letter on standard A-4 white paper with 0.5-inch margins, folds it randomly into five creases, and stuffs it into an opaque envelope. How should the Secretary instruct the clerk to revise the physical appearance as per Chapter 9?', 'Switch to A-5 yellow paper with 3-inch margins and 1 fold', 'Maintain balanced 1.5-inch margins on all four sides of A-4 white paper, fold neatly in 2 to 3 folds, and use a window envelope matching the inside address', 'Keep 0.5-inch margins so the Reference Number can fit next to the Complimentary Close', 'Print double-sided with zero paragraph spacing to reduce paper cost', 'B', 'Chapter 9 (Textbook p. 143, Physical Appearance of Business Letter) outlines standard professional norms: use clean A-4 white paper, leave roughly 1.5-inch margins on all four sides (top, bottom, left, right) for balanced framing, fold the letter carefully into 2 or 3 neat folds, and prefer window envelopes so the inside address shows cleanly.'),
    ('70000000-0009-4000-8000-000000000006'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 6, 'In a Company Secretary''s business letter layout, what does the Reference Number format "91/p/2019" placed on the left side below the Heading signify?', 'Pin code / Postal zone / Century', 'Letter Serial Number / Department / Year', 'Page count / Proxy count / Year', 'Corporate Identification Number (CIN) / Director DIN / Year', 'B', 'Chapter 9 (Textbook p. 140, Reference Number) illustrates a typical reference number such as "91/p/2019" positioned on the left margin below the heading. Here "91" denotes the outgoing letter serial number, "p" denotes the originating department (e.g., personnel/secretarial), and "2019" denotes the year-making future filing and tracing effortless.'),
    ('70000000-0009-4000-8000-000000000007'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 7, 'In the "Minutes" written by a Company Secretary after a company meeting, whose signatures authenticate the recorded proceedings as per Chapter 9?', 'Only the Company Secretary''s signature is needed', 'Signed by the Chairman and counter-signed by the Secretary', 'Signed by the Statutory Auditor and the Chief Financial Officer', 'Signed by any two minority shareholders present at the meeting', 'B', 'Chapter 9 (Textbook p. 144, Minutes) states that minutes are written by the Secretary after the meeting, kept in a separate Minute Book, and serve as authentic legal evidence of decisions taken. They must be signed by the Chairman of the meeting and counter-signed by the Secretary.'),
    ('70000000-0009-4000-8000-000000000008'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 8, 'Evaluate the following two statements based on Chapter 9:
Statement 1: The Heading of every official business letter issued by an Indian company must include its Corporate Identification Number (CIN) along with registered office and contact details.
Statement 2: While addressing a partnership firm in the Inside Address, the courtesy title "Messer" or "M/s" is used before the firm''s name.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements are factual highlights from Chapter 9 (Textbook pp. 139-140). Under Layout of a Business Letter, the Heading (letterhead) carries the company''s name, registered office, email/website, and statutory Corporate Identification Number (CIN). For Inside Address courtesy titles, "Shri/Smt." applies to individuals while "Messer" ("M/s") is used for partnership firms.'),
    ('70000000-0009-4000-8000-000000000009'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 9, 'Which pair correctly links the bottom-left "Identification Initials" and the bottom-right "Signature" section of a formal business letter?', 'Identification Initials show the Chairman and Auditor; Signature makes only the Typist legally responsible', 'Identification Initials show the Dictator and Typist of the letter; Signature identifies the authorised person who bears legal responsibility for its contents', 'Identification Initials show the CIN and TAN; Signature is optional when a company stamp is affixed', 'Identification Initials list the Enclosures; Signature must match the American date format', 'B', 'Chapter 9 (Textbook pp. 141-142) explains both sections distinctly: the Signature (placed below the complimentary close on the right) authenticates the letter and makes the signing officer responsible for its contents. Identification Initials (placed at the bottom left below Encl./C.C.) record the initials of the person who dictated the letter and the typist who typed it.'),
    ('70000000-0009-4000-8000-000000000010'::uuid, 'sp-ch9-mcq', 'sp', 'SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)', 10, true, 10, 'Suppose a company wishes to evaluate a proposed factory site in another district before taking a final expansion decision. How does Chapter 9 classify the written report prepared by the Secretary or committee on this site inspection?', 'A Statutory Report mandated annually by Section 96', 'A Non-Statutory Report prepared for internal managerial decision-making', 'A Bare Statement Agenda filed with the SEBI', 'A Secretarial Audit Report under Section 204', 'B', 'Chapter 9 (Textbook p. 144, Reports) distinguishes between Statutory Reports (mandated under the Companies Act, e.g., Annual Report, Auditors'' Report) and Non-Statutory Reports (prepared voluntarily or on Board instructions for internal planning-specifically citing a report on suitability of a site for opening a new branch/plant).')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 10: Correspondence with Directors (sp-ch10-mcq)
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
  v.explanation,
  now() - interval '90 seconds'
from (
  values
    ('70000000-0010-4000-8000-000000000001'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Why must a Company Secretary exercise the precaution of "Initiative" when corresponding with members of the Board of Directors?', 'To take final policy decisions on behalf of the Managing Director without Board approval', 'To proactively remind directors in advance about statutory meetings, compliance deadlines, and important Board procedures', 'To replace the Chairperson during voting by show of hands', 'To withhold minutes from directors who were absent from a Board Meeting', 'B', 'Chapter 10 (Textbook p. 150, Precautions to be taken by the Secretary while corresponding with Directors) identifies five core precautions: Prompt Reply, Politeness, Initiative, Accuracy, and Brevity. "Initiative" requires the Secretary to proactively alert and remind directors ahead of scheduled Board/General Meetings and statutory obligations.'),
    ('70000000-0010-4000-8000-000000000002'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'What is the core governance objective behind Section 184 of the Companies Act, 2013 requiring a director to disclose any personal interest in a contract or arrangement?', 'To prevent conflicts of interest and ensure the interested director does not participate in Board discussions or voting on that contract', 'To allow the interested director to fix sole selling agency commissions unilaterally', 'To grant automatic leave of absence to the interested director for 12 months', 'To waive the requirement of passing a Board Resolution for related-party appointments', 'A', 'Chapter 10 (Textbook pp. 150, 152, Disclosure of Personal Interest by a Director u/s 184) explains that directors stand in a fiduciary position toward the company. Disclosing direct or indirect personal interest (or that of relatives) prevents conflict of interest, and the interested director must NOT participate in the Board Meeting item concerning that contract.'),
    ('70000000-0010-4000-8000-000000000003'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'When a director misses a Board Meeting and requests an update on decisions taken, why does the Secretary send a copy of the "Draft Minutes" to that absent director?', 'To enable the absent director to review resolutions passed, verify accuracy, and offer comments before confirmation', 'Because sending draft minutes cancels the director''s absence under Section 167(1)(b)', 'Because draft minutes replace the mandatory 7-day notice of the next Board Meeting', 'Because Section 118(1) requires every shareholder to sign Board minutes', 'A', 'Chapter 10 (Textbook pp. 150, 153, Report to a Director who was absent for a Board Meeting u/s 118(1)) notes that every director-including one who could not attend-has a right to be informed of Board proceedings. Sending the draft minutes within 15 days enables the absent director to stay updated on key resolutions and offer observations before confirmation.'),
    ('70000000-0010-4000-8000-000000000004'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Mr. Atul N. Shah is a director of Diamond Co. Ltd. The company plans to appoint Ms. Neelam R. Shah, his relative, as its sole selling agent at an upcoming Board Meeting. Acting on the Chairman''s instructions, what specific compliance action must the Company Secretary request from Mr. Shah in the letter?', 'Submit his resignation immediately before the AGM', 'Disclose the nature of his concern or interest in writing under Section 184 at the Board Meeting and abstain from participating in that discussion', 'Open a separate Dividend Account in his personal name', 'Nominate a proxy to attend the Board Meeting and vote on the sole selling agency contract', 'B', 'In the Specimen Letter in Chapter 10 (Textbook p. 152, Diamond Co. Ltd. - Disclosure of Personal Interest), the Secretary reminds Director Mr. Atul N. Shah about the proposed appointment of his relative as sole selling agent, requests formal written disclosure of his interest under Section 184, and confirms he cannot participate in the Board''s deliberation on that contract.'),
    ('70000000-0010-4000-8000-000000000005'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Mr. Vikram Desai, a director on the Board of Deccan Foods Ltd., applied in advance for leave of absence due to medical travel and consequently missed ALL four Board Meetings held over a 12-month period. When the Secretary writes to caution him under Section 167(1)(b), what is his legal status?', 'Safe from disqualification because prior leave of absence was approved by the Chairman', 'His office as director becomes vacant automatically because Section 167(1)(b) applies whenever a director misses ALL Board Meetings during 12 months, even if leave of absence was granted', 'Subject only to a Rs. 5,000 fine while retaining his directorship indefinitely', 'Eligible to count a single telephone call as formal Board Meeting attendance', 'B', 'Chapter 10 (Textbook pp. 150, 154, Absenteeism of a Director at Board Meetings u/s 167(1)(b)) emphasizes a crucial strict rule: if a director absents themselves from ALL Board Meetings held during a period of 12 months, WITH OR WITHOUT seeking leave of absence from the Board, their office of director shall vacate.'),
    ('70000000-0010-4000-8000-000000000006'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Under Section 118(1) and Secretarial Standards as illustrated in Chapter 10, within how many days from the conclusion of a Board Meeting should the Secretary circulate the draft minutes to an absent director upon request?', 'Within 48 hours', 'Within 7 days', 'Within 15 days', 'Within 45 days', 'C', 'Chapter 10 (Textbook pp. 150, 153, Specimen Letter: Report to a Director who was absent for the Board Meeting) highlights that draft minutes of the Board Meeting are sent to all directors-including an absent director requesting a report-within 15 days from the date of the meeting so they can review the resolutions passed.'),
    ('70000000-0010-4000-8000-000000000007'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Under whose specific instruction does the Company Secretary dispatch a formal reminder letter to a director regarding consecutive absences from Board Meetings under Section 167(1)(b)?', 'The Registrar of Companies (ROC)', 'The Chairperson of the Board', 'The Statutory Auditor', 'The Company''s Banker', 'B', 'Chapter 10 (Textbook p. 154, Specimen Letter: Reminding Director about Absenteeism) shows that the Secretary acts under the explicit instruction of the Chairperson ("As instructed by the Chairperson of our company...") when alerting a director that missing further Board Meetings within the 12-month window will vacate their office under Section 167(1)(b).'),
    ('70000000-0010-4000-8000-000000000008'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Consider the following two statements regarding Board Meeting correspondence in Chapter 10:
Statement 1: The Specimen Notice and Agenda of a Routine Board Meeting may include items such as approving share transfer applications, reviewing financial position, and passing a resolution to open a Dividend Account.
Statement 2: Because Directors are busy executives, Accuracy and Brevity require the Secretary to present exact facts concisely without lengthy irrelevant wording.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Chapter 10 accurately. On Textbook p. 151 (Specimen Notice & Agenda of Routine Board Meeting), agenda items specifically include confirmation of previous minutes, share transfer applications, reviewing financial position, and opening a Dividend Account with the bank. On p. 150, Accuracy and Brevity are emphasized because directors have limited time.'),
    ('70000000-0010-4000-8000-000000000009'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Compare "Prompt Reply" and "Politeness" in secretarial correspondence with directors: which statement best reflects the Secretary''s statutory position relative to Directors?', 'The Secretary acts as a superior authority over the Board and enforces disciplinary fines directly', 'Directors hold supreme policy-making authority as elected representatives; therefore, the Secretary-as an administrative and compliance officer-must respond immediately without delay and maintain utmost courtesy even when conveying sensitive reminders', 'The Secretary only needs to reply promptly to the Managing Director, not to independent or non-executive directors', 'Politeness allows the Secretary to omit statutory section numbers such as Section 167(1)(b) or Section 184 from director letters', 'B', 'Chapter 10 (Textbook pp. 149-150) underscores that while Directors are the elected representatives managing policy, the Secretary coordinates all Board business. Even when issuing delicate reminders like Section 184 conflict disclosures or Section 167(1)(b) absenteeism notices, the Secretary must combine promptness with respectful, tactful language and exact legal references.'),
    ('70000000-0010-4000-8000-000000000010'::uuid, 'sp', 'sp-ch10-mcq', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 'Which of the following is NOT one of the four specific circumstances of Secretarial Correspondence with Directors covered in Chapter 10 of the textbook?', 'Notice and Agenda of a Routine Board Meeting', 'Disclosure of personal interest by a director under Section 184', 'Requesting a director to personally guarantee the company''s Letter of Credit with a foreign supplier', 'Sending a report/draft minutes to a director absent from a Board Meeting and reminding a director about absenteeism', 'C', 'Chapter 10 (Textbook pp. 150-154) covers precisely four circumstances of correspondence with directors: (1) Notice & Agenda of Routine Board Meeting, (2) Disclosure of personal interest (Sec 184), (3) Report to an absent director (Sec 118(1)), and (4) Reminder on absenteeism (Sec 167(1)(b)). Letter of Credit requests belong to Correspondence with Banks in Chapter 11.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '90 seconds'
from (
  values
    ('70000000-0010-4000-8000-000000000001'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 1, 'Why must a Company Secretary exercise the precaution of "Initiative" when corresponding with members of the Board of Directors?', 'To take final policy decisions on behalf of the Managing Director without Board approval', 'To proactively remind directors in advance about statutory meetings, compliance deadlines, and important Board procedures', 'To replace the Chairperson during voting by show of hands', 'To withhold minutes from directors who were absent from a Board Meeting', 'B', 'Chapter 10 (Textbook p. 150, Precautions to be taken by the Secretary while corresponding with Directors) identifies five core precautions: Prompt Reply, Politeness, Initiative, Accuracy, and Brevity. "Initiative" requires the Secretary to proactively alert and remind directors ahead of scheduled Board/General Meetings and statutory obligations.'),
    ('70000000-0010-4000-8000-000000000002'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 2, 'What is the core governance objective behind Section 184 of the Companies Act, 2013 requiring a director to disclose any personal interest in a contract or arrangement?', 'To prevent conflicts of interest and ensure the interested director does not participate in Board discussions or voting on that contract', 'To allow the interested director to fix sole selling agency commissions unilaterally', 'To grant automatic leave of absence to the interested director for 12 months', 'To waive the requirement of passing a Board Resolution for related-party appointments', 'A', 'Chapter 10 (Textbook pp. 150, 152, Disclosure of Personal Interest by a Director u/s 184) explains that directors stand in a fiduciary position toward the company. Disclosing direct or indirect personal interest (or that of relatives) prevents conflict of interest, and the interested director must NOT participate in the Board Meeting item concerning that contract.'),
    ('70000000-0010-4000-8000-000000000003'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 3, 'When a director misses a Board Meeting and requests an update on decisions taken, why does the Secretary send a copy of the "Draft Minutes" to that absent director?', 'To enable the absent director to review resolutions passed, verify accuracy, and offer comments before confirmation', 'Because sending draft minutes cancels the director''s absence under Section 167(1)(b)', 'Because draft minutes replace the mandatory 7-day notice of the next Board Meeting', 'Because Section 118(1) requires every shareholder to sign Board minutes', 'A', 'Chapter 10 (Textbook pp. 150, 153, Report to a Director who was absent for a Board Meeting u/s 118(1)) notes that every director-including one who could not attend-has a right to be informed of Board proceedings. Sending the draft minutes within 15 days enables the absent director to stay updated on key resolutions and offer observations before confirmation.'),
    ('70000000-0010-4000-8000-000000000004'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 4, 'Mr. Atul N. Shah is a director of Diamond Co. Ltd. The company plans to appoint Ms. Neelam R. Shah, his relative, as its sole selling agent at an upcoming Board Meeting. Acting on the Chairman''s instructions, what specific compliance action must the Company Secretary request from Mr. Shah in the letter?', 'Submit his resignation immediately before the AGM', 'Disclose the nature of his concern or interest in writing under Section 184 at the Board Meeting and abstain from participating in that discussion', 'Open a separate Dividend Account in his personal name', 'Nominate a proxy to attend the Board Meeting and vote on the sole selling agency contract', 'B', 'In the Specimen Letter in Chapter 10 (Textbook p. 152, Diamond Co. Ltd. - Disclosure of Personal Interest), the Secretary reminds Director Mr. Atul N. Shah about the proposed appointment of his relative as sole selling agent, requests formal written disclosure of his interest under Section 184, and confirms he cannot participate in the Board''s deliberation on that contract.'),
    ('70000000-0010-4000-8000-000000000005'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 5, 'Mr. Vikram Desai, a director on the Board of Deccan Foods Ltd., applied in advance for leave of absence due to medical travel and consequently missed ALL four Board Meetings held over a 12-month period. When the Secretary writes to caution him under Section 167(1)(b), what is his legal status?', 'Safe from disqualification because prior leave of absence was approved by the Chairman', 'His office as director becomes vacant automatically because Section 167(1)(b) applies whenever a director misses ALL Board Meetings during 12 months, even if leave of absence was granted', 'Subject only to a Rs. 5,000 fine while retaining his directorship indefinitely', 'Eligible to count a single telephone call as formal Board Meeting attendance', 'B', 'Chapter 10 (Textbook pp. 150, 154, Absenteeism of a Director at Board Meetings u/s 167(1)(b)) emphasizes a crucial strict rule: if a director absents themselves from ALL Board Meetings held during a period of 12 months, WITH OR WITHOUT seeking leave of absence from the Board, their office of director shall vacate.'),
    ('70000000-0010-4000-8000-000000000006'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 6, 'Under Section 118(1) and Secretarial Standards as illustrated in Chapter 10, within how many days from the conclusion of a Board Meeting should the Secretary circulate the draft minutes to an absent director upon request?', 'Within 48 hours', 'Within 7 days', 'Within 15 days', 'Within 45 days', 'C', 'Chapter 10 (Textbook pp. 150, 153, Specimen Letter: Report to a Director who was absent for the Board Meeting) highlights that draft minutes of the Board Meeting are sent to all directors-including an absent director requesting a report-within 15 days from the date of the meeting so they can review the resolutions passed.'),
    ('70000000-0010-4000-8000-000000000007'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 7, 'Under whose specific instruction does the Company Secretary dispatch a formal reminder letter to a director regarding consecutive absences from Board Meetings under Section 167(1)(b)?', 'The Registrar of Companies (ROC)', 'The Chairperson of the Board', 'The Statutory Auditor', 'The Company''s Banker', 'B', 'Chapter 10 (Textbook p. 154, Specimen Letter: Reminding Director about Absenteeism) shows that the Secretary acts under the explicit instruction of the Chairperson ("As instructed by the Chairperson of our company...") when alerting a director that missing further Board Meetings within the 12-month window will vacate their office under Section 167(1)(b).'),
    ('70000000-0010-4000-8000-000000000008'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 8, 'Consider the following two statements regarding Board Meeting correspondence in Chapter 10:
Statement 1: The Specimen Notice and Agenda of a Routine Board Meeting may include items such as approving share transfer applications, reviewing financial position, and passing a resolution to open a Dividend Account.
Statement 2: Because Directors are busy executives, Accuracy and Brevity require the Secretary to present exact facts concisely without lengthy irrelevant wording.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Chapter 10 accurately. On Textbook p. 151 (Specimen Notice & Agenda of Routine Board Meeting), agenda items specifically include confirmation of previous minutes, share transfer applications, reviewing financial position, and opening a Dividend Account with the bank. On p. 150, Accuracy and Brevity are emphasized because directors have limited time.'),
    ('70000000-0010-4000-8000-000000000009'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 9, 'Compare "Prompt Reply" and "Politeness" in secretarial correspondence with directors: which statement best reflects the Secretary''s statutory position relative to Directors?', 'The Secretary acts as a superior authority over the Board and enforces disciplinary fines directly', 'Directors hold supreme policy-making authority as elected representatives; therefore, the Secretary-as an administrative and compliance officer-must respond immediately without delay and maintain utmost courtesy even when conveying sensitive reminders', 'The Secretary only needs to reply promptly to the Managing Director, not to independent or non-executive directors', 'Politeness allows the Secretary to omit statutory section numbers such as Section 167(1)(b) or Section 184 from director letters', 'B', 'Chapter 10 (Textbook pp. 149-150) underscores that while Directors are the elected representatives managing policy, the Secretary coordinates all Board business. Even when issuing delicate reminders like Section 184 conflict disclosures or Section 167(1)(b) absenteeism notices, the Secretary must combine promptness with respectful, tactful language and exact legal references.'),
    ('70000000-0010-4000-8000-000000000010'::uuid, 'sp-ch10-mcq', 'sp', 'SP - Chapter 10: Correspondence with Directors (MCQ Test)', 10, true, 10, 'Which of the following is NOT one of the four specific circumstances of Secretarial Correspondence with Directors covered in Chapter 10 of the textbook?', 'Notice and Agenda of a Routine Board Meeting', 'Disclosure of personal interest by a director under Section 184', 'Requesting a director to personally guarantee the company''s Letter of Credit with a foreign supplier', 'Sending a report/draft minutes to a director absent from a Board Meeting and reminding a director about absenteeism', 'C', 'Chapter 10 (Textbook pp. 150-154) covers precisely four circumstances of correspondence with directors: (1) Notice & Agenda of Routine Board Meeting, (2) Disclosure of personal interest (Sec 184), (3) Report to an absent director (Sec 118(1)), and (4) Reminder on absenteeism (Sec 167(1)(b)). Letter of Credit requests belong to Correspondence with Banks in Chapter 11.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 11: Correspondence with Banks (sp-ch11-mcq)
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
  v.explanation,
  now() - interval '100 seconds'
from (
  values
    ('70000000-0011-4000-8000-000000000001'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'How does a commercial bank generate its core profit margin while performing its two primary functions of accepting deposits and granting loans?', 'By charging a higher rate of interest on loans and advances than the rate of interest paid on deposits', 'By paying higher interest on Current Accounts than on Long-term Loans', 'By charging interest on the total sanctioned Cash Credit limit even when zero rupees are withdrawn', 'By collecting stamp duty on every Bill of Exchange discounted', 'A', 'Chapter 11 (Textbook p. 159, Primary Functions of a Bank) explains that a bank accepts deposits from savers at a lower rate of interest and lends those funds to borrowers at a higher rate of interest. The difference (spread) between the lending interest earned and deposit interest paid constitutes the bank''s primary profit.'),
    ('70000000-0011-4000-8000-000000000002'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'What key difference separates "Advances" (like Overdraft and Cash Credit) from "Term Loans" in how interest is charged to a corporate borrower?', 'In Term Loans, interest is charged only on daily peak balances; in Advances, interest is charged on the entire sanctioned ceiling', 'Term Loans credit the full loan amount to the borrower''s account and charge interest on the whole loan, whereas Advances charge interest ONLY on the actual amount withdrawn', 'Advances are available exclusively for periods above 5 years, whereas Term Loans are repayable on demand', 'Term Loans require no collateral security, whereas Advances prohibit any security such as FDRs or stock', 'B', 'Chapter 11 (Textbook p. 160, Granting Loans and Advances) clearly distinguishes Loans from Advances: a Term Loan (short, medium, or long term) is credited to the borrower''s loan account and interest runs on the full amount, whereas in Advances (Overdraft, Cash Credit), interest is charged strictly on the actual amount withdrawn-not on the total sanctioned limit.'),
    ('70000000-0011-4000-8000-000000000003'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'What is the essential purpose of a "Letter of Credit (LC)" issued by an importer''s bank to a foreign exporter?', 'It allows the company to stop payment on a lost bearer cheque', 'It provides a bank guarantee on the buyer''s behalf assuring the foreign seller of payment upon fulfilling agreed shipping terms', 'It converts the importer''s Current Account into a Recurring Deposit Account', 'It enables an employee to deposit monthly salary savings through a passbook', 'B', 'Chapter 11 (Textbook pp. 162, 168, Letter of Credit) explains that in foreign trade, an unknown buyer faces trust barriers. A Letter of Credit is a guarantee given by the importer''s bank to the overseas supplier assuring that payment will be honoured on compliance with contract conditions (such as Platinum Co. Ltd.''s 80,00,000 Yen LC against FDR).'),
    ('70000000-0011-4000-8000-000000000004'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'A newly incorporated public company sends a letter to its bank requesting immediate Stop Payment of a misplaced cheque dated 12th August. Which mandatory set of particulars MUST the Secretary include in the letter so the bank can act without delay?', 'Only the company''s CIN and the name of the Company Secretary', 'Account number, cheque number, date of issue, exact amount, and name of the payee', 'Copies of the Memorandum of Association, TAN card, and audited Balance Sheet', 'Only the date of the last Annual General Meeting and the cheque book serial cover', 'B', 'In the Specimen Letter for "Stop Payment of Cheque" in Chapter 11 (Textbook p. 166, Platinum Co. Ltd.), the Secretary clearly mentions five critical identifiers: the Current Account number, the exact Cheque Number, Date of the cheque, Amount (Rs. 70,000 in the specimen), and Payee''s name-and asks the bank to confirm action taken.'),
    ('70000000-0011-4000-8000-000000000005'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'A textile company needs flexible working capital for 6 months against its inventory of cotton yarn and finished fabric rather than an existing fixed deposit. Which credit facility and security arrangement from Chapter 11 matches this need?', 'Cash Credit opened as a separate account against pledge or hypothecation of stock of raw material and finished goods', 'Long-term Loan for more than 5 years against a Safe Deposit Vault locker key', 'Recurring Deposit Account linked to a Depository Participant', 'Savings Account overdraft secured exclusively by a salary slip', 'A', 'Chapter 11 (Textbook p. 161, Cash Credit) describes Cash Credit as an important working-capital advance extended through a separate Cash Credit account against tangible current-asset securities such as stock of raw materials and finished goods. Interest is charged only on the sum actually drawn from the Cash Credit account.'),
    ('70000000-0011-4000-8000-000000000006'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'Which statutory section of the Banking Regulation Act, 1949 defines "Banking" as accepting deposits of money from the public for lending or investment, repayable on demand or otherwise, and withdrawable by cheque, draft, order, or otherwise?', 'Section 5(1)(b) of the Banking Regulation Act, 1949', 'Section 173(3) of the Companies Act, 2013', 'Section 48 of the Reserve Bank of India Act, 1934', 'Section 184 of the Negotiable Instruments Act, 1881', 'A', 'Chapter 11 (Textbook p. 158, Definition of Bank) cites Section 5(1)(b) of the Banking Regulation Act, 1949 for the legal definition of "Banking", and Section 5(c) of the same Act for defining a "Banking Company" as any company which transacts the business of banking in India.'),
    ('70000000-0011-4000-8000-000000000007'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'How does the interest rate on a Recurring Deposit Account compare with Savings Deposits and Fixed Deposits according to Chapter 11?', 'Lower than a Current Account and zero on maturity', 'Higher than a Savings Deposit but lower than a Fixed Deposit', 'Higher than a Long-term Loan and equal to Call Loans', 'Always identical to a Savings Deposit rate', 'B', 'Chapter 11 (Textbook p. 160, Recurring Deposit) states that a Recurring Deposit encourages regular monthly savings of a fixed amount over a chosen period (such as 1 to 10 years), and its rate of interest is higher than that offered on a Savings Account while remaining lower than a Fixed Deposit (FDR).'),
    ('70000000-0011-4000-8000-000000000008'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'Evaluate the following two statements regarding a company opening a Current Account as per the Specimen Letter in Chapter 11:
Statement 1: The application is accompanied by 8 enclosures, including certified copies of the MOA, AOA, Certificate of Incorporation, Board Resolution, PAN & TAN cards, and a Specimen Signature Card.
Statement 2: In Platinum Co. Ltd.''s Board Resolution specimen, the Current Account is operated jointly by any two Directors along with the Company Secretary, accompanied by an initial cash deposit.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Chapter 11 (Textbook pp. 164-165, Specimen Letter: Requesting a Bank to open a Current Account) lists all 8 enclosures-Application Form, Board Resolution, MOA, AOA, Certificate of Incorporation, List of Directors, Specimen Signature Card, and PAN/TAN copies-and specifically notes operation by two Directors and the Company Secretary along with an initial deposit of Rs. 3,000.'),
    ('70000000-0011-4000-8000-000000000009'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'How does Chapter 11 distinguish a bank''s "Agency Functions" from its "General Utility Functions" when serving corporate clients?', 'Acting as Depository Participant (DP) and Banker to the Issue are Agency Functions, whereas Safe Deposit Vaults, Letter of Credit, and RTGS/NEFT are Utility Functions', 'Safe Deposit Vaults and Travellers Cheques are Agency Functions, whereas Acting as Executor and Trustee are Utility Functions', 'Accepting Fixed Deposits is an Agency Function, whereas Cash Credit is a Utility Function', 'Issuing Status Reports is an Agency Function, whereas buying/selling shares as a DP is a Primary Function', 'A', 'Chapter 11 (Textbook pp. 161-162, Secondary Functions of Commercial Banks) groups Secondary Functions into Agency Functions (periodic payments, cheque collection, acting as Depository Participant/D.P., Banker to the Issue / Lead Manager, Trustee/Executor) and Utility Functions (Safe deposit vaults/lockers, Letter of Credit, Forex, Status Report, Travellers Cheques, RTGS/NEFT/ECS/NACH).'),
    ('70000000-0011-4000-8000-000000000010'::uuid, 'sp', 'sp-ch11-mcq', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 'In the "Precautions to be taken by the Secretary while corresponding with Banks", why is "Secrecy" listed as a vital precaution?', 'Because the Secretary must conceal the company''s PAN and MOA from its own bank', 'Because confidential internal company matters and financial figures should not be unnecessarily leaked or exposed while framing routine bank correspondence', 'Because the Secretary is prohibited from disclosing the payee name when stopping a cheque', 'Because bank letters must never carry the company''s official CIN or address', 'B', 'Chapter 11 (Textbook p. 163, Precautions in Correspondence with Banks) highlights Secrecy alongside Prompt Reply, Courtesy, Clarity, Accuracy, Brevity, and Legal Procedure. While providing accurate facts required by the bank, the Secretary must ensure sensitive confidential information of the company is safeguarded and never loosely divulged.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '100 seconds'
from (
  values
    ('70000000-0011-4000-8000-000000000001'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 1, 'How does a commercial bank generate its core profit margin while performing its two primary functions of accepting deposits and granting loans?', 'By charging a higher rate of interest on loans and advances than the rate of interest paid on deposits', 'By paying higher interest on Current Accounts than on Long-term Loans', 'By charging interest on the total sanctioned Cash Credit limit even when zero rupees are withdrawn', 'By collecting stamp duty on every Bill of Exchange discounted', 'A', 'Chapter 11 (Textbook p. 159, Primary Functions of a Bank) explains that a bank accepts deposits from savers at a lower rate of interest and lends those funds to borrowers at a higher rate of interest. The difference (spread) between the lending interest earned and deposit interest paid constitutes the bank''s primary profit.'),
    ('70000000-0011-4000-8000-000000000002'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 2, 'What key difference separates "Advances" (like Overdraft and Cash Credit) from "Term Loans" in how interest is charged to a corporate borrower?', 'In Term Loans, interest is charged only on daily peak balances; in Advances, interest is charged on the entire sanctioned ceiling', 'Term Loans credit the full loan amount to the borrower''s account and charge interest on the whole loan, whereas Advances charge interest ONLY on the actual amount withdrawn', 'Advances are available exclusively for periods above 5 years, whereas Term Loans are repayable on demand', 'Term Loans require no collateral security, whereas Advances prohibit any security such as FDRs or stock', 'B', 'Chapter 11 (Textbook p. 160, Granting Loans and Advances) clearly distinguishes Loans from Advances: a Term Loan (short, medium, or long term) is credited to the borrower''s loan account and interest runs on the full amount, whereas in Advances (Overdraft, Cash Credit), interest is charged strictly on the actual amount withdrawn-not on the total sanctioned limit.'),
    ('70000000-0011-4000-8000-000000000003'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 3, 'What is the essential purpose of a "Letter of Credit (LC)" issued by an importer''s bank to a foreign exporter?', 'It allows the company to stop payment on a lost bearer cheque', 'It provides a bank guarantee on the buyer''s behalf assuring the foreign seller of payment upon fulfilling agreed shipping terms', 'It converts the importer''s Current Account into a Recurring Deposit Account', 'It enables an employee to deposit monthly salary savings through a passbook', 'B', 'Chapter 11 (Textbook pp. 162, 168, Letter of Credit) explains that in foreign trade, an unknown buyer faces trust barriers. A Letter of Credit is a guarantee given by the importer''s bank to the overseas supplier assuring that payment will be honoured on compliance with contract conditions (such as Platinum Co. Ltd.''s 80,00,000 Yen LC against FDR).'),
    ('70000000-0011-4000-8000-000000000004'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 4, 'A newly incorporated public company sends a letter to its bank requesting immediate Stop Payment of a misplaced cheque dated 12th August. Which mandatory set of particulars MUST the Secretary include in the letter so the bank can act without delay?', 'Only the company''s CIN and the name of the Company Secretary', 'Account number, cheque number, date of issue, exact amount, and name of the payee', 'Copies of the Memorandum of Association, TAN card, and audited Balance Sheet', 'Only the date of the last Annual General Meeting and the cheque book serial cover', 'B', 'In the Specimen Letter for "Stop Payment of Cheque" in Chapter 11 (Textbook p. 166, Platinum Co. Ltd.), the Secretary clearly mentions five critical identifiers: the Current Account number, the exact Cheque Number, Date of the cheque, Amount (Rs. 70,000 in the specimen), and Payee''s name-and asks the bank to confirm action taken.'),
    ('70000000-0011-4000-8000-000000000005'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 5, 'A textile company needs flexible working capital for 6 months against its inventory of cotton yarn and finished fabric rather than an existing fixed deposit. Which credit facility and security arrangement from Chapter 11 matches this need?', 'Cash Credit opened as a separate account against pledge or hypothecation of stock of raw material and finished goods', 'Long-term Loan for more than 5 years against a Safe Deposit Vault locker key', 'Recurring Deposit Account linked to a Depository Participant', 'Savings Account overdraft secured exclusively by a salary slip', 'A', 'Chapter 11 (Textbook p. 161, Cash Credit) describes Cash Credit as an important working-capital advance extended through a separate Cash Credit account against tangible current-asset securities such as stock of raw materials and finished goods. Interest is charged only on the sum actually drawn from the Cash Credit account.'),
    ('70000000-0011-4000-8000-000000000006'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 6, 'Which statutory section of the Banking Regulation Act, 1949 defines "Banking" as accepting deposits of money from the public for lending or investment, repayable on demand or otherwise, and withdrawable by cheque, draft, order, or otherwise?', 'Section 5(1)(b) of the Banking Regulation Act, 1949', 'Section 173(3) of the Companies Act, 2013', 'Section 48 of the Reserve Bank of India Act, 1934', 'Section 184 of the Negotiable Instruments Act, 1881', 'A', 'Chapter 11 (Textbook p. 158, Definition of Bank) cites Section 5(1)(b) of the Banking Regulation Act, 1949 for the legal definition of "Banking", and Section 5(c) of the same Act for defining a "Banking Company" as any company which transacts the business of banking in India.'),
    ('70000000-0011-4000-8000-000000000007'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 7, 'How does the interest rate on a Recurring Deposit Account compare with Savings Deposits and Fixed Deposits according to Chapter 11?', 'Lower than a Current Account and zero on maturity', 'Higher than a Savings Deposit but lower than a Fixed Deposit', 'Higher than a Long-term Loan and equal to Call Loans', 'Always identical to a Savings Deposit rate', 'B', 'Chapter 11 (Textbook p. 160, Recurring Deposit) states that a Recurring Deposit encourages regular monthly savings of a fixed amount over a chosen period (such as 1 to 10 years), and its rate of interest is higher than that offered on a Savings Account while remaining lower than a Fixed Deposit (FDR).'),
    ('70000000-0011-4000-8000-000000000008'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 8, 'Evaluate the following two statements regarding a company opening a Current Account as per the Specimen Letter in Chapter 11:
Statement 1: The application is accompanied by 8 enclosures, including certified copies of the MOA, AOA, Certificate of Incorporation, Board Resolution, PAN & TAN cards, and a Specimen Signature Card.
Statement 2: In Platinum Co. Ltd.''s Board Resolution specimen, the Current Account is operated jointly by any two Directors along with the Company Secretary, accompanied by an initial cash deposit.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Chapter 11 (Textbook pp. 164-165, Specimen Letter: Requesting a Bank to open a Current Account) lists all 8 enclosures-Application Form, Board Resolution, MOA, AOA, Certificate of Incorporation, List of Directors, Specimen Signature Card, and PAN/TAN copies-and specifically notes operation by two Directors and the Company Secretary along with an initial deposit of Rs. 3,000.'),
    ('70000000-0011-4000-8000-000000000009'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 9, 'How does Chapter 11 distinguish a bank''s "Agency Functions" from its "General Utility Functions" when serving corporate clients?', 'Acting as Depository Participant (DP) and Banker to the Issue are Agency Functions, whereas Safe Deposit Vaults, Letter of Credit, and RTGS/NEFT are Utility Functions', 'Safe Deposit Vaults and Travellers Cheques are Agency Functions, whereas Acting as Executor and Trustee are Utility Functions', 'Accepting Fixed Deposits is an Agency Function, whereas Cash Credit is a Utility Function', 'Issuing Status Reports is an Agency Function, whereas buying/selling shares as a DP is a Primary Function', 'A', 'Chapter 11 (Textbook pp. 161-162, Secondary Functions of Commercial Banks) groups Secondary Functions into Agency Functions (periodic payments, cheque collection, acting as Depository Participant/D.P., Banker to the Issue / Lead Manager, Trustee/Executor) and Utility Functions (Safe deposit vaults/lockers, Letter of Credit, Forex, Status Report, Travellers Cheques, RTGS/NEFT/ECS/NACH).'),
    ('70000000-0011-4000-8000-000000000010'::uuid, 'sp-ch11-mcq', 'sp', 'SP - Chapter 11: Correspondence with Banks (MCQ Test)', 10, true, 10, 'In the "Precautions to be taken by the Secretary while corresponding with Banks", why is "Secrecy" listed as a vital precaution?', 'Because the Secretary must conceal the company''s PAN and MOA from its own bank', 'Because confidential internal company matters and financial figures should not be unnecessarily leaked or exposed while framing routine bank correspondence', 'Because the Secretary is prohibited from disclosing the payee name when stopping a cheque', 'Because bank letters must never carry the company''s official CIN or address', 'B', 'Chapter 11 (Textbook p. 163, Precautions in Correspondence with Banks) highlights Secrecy alongside Prompt Reply, Courtesy, Clarity, Accuracy, Brevity, and Legal Procedure. While providing accurate facts required by the bank, the Secretary must ensure sensitive confidential information of the company is safeguarded and never loosely divulged.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- SP Chapter 12: Correspondence with Statutory Authorities (sp-ch12-mcq)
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
  v.explanation,
  now() - interval '110 seconds'
from (
  values
    ('70000000-0012-4000-8000-000000000001'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'What is the core institutional role of the National Company Law Tribunal (NCLT) in relation to ordinary Civil Courts under corporate law?', 'It operates as an advisory sub-committee of the Mumbai Stock Exchange', 'It acts as a quasi-judicial body exercising exclusive jurisdiction over corporate disputes, winding up, reconstruction, and oppression/mismanagement-barring Civil Courts', 'It functions solely as an online portal for generating Form SH-7 challans', 'It supervises the day-to-day branch opening of commercial banks', 'B', 'Chapter 12 (Textbook p. 176, National Company Law Tribunal - NCLT) explains that NCLT was constituted in June 2016 as a quasi-judicial body to handle corporate disputes expeditiously. No Civil Court has jurisdiction to entertain matters over which the NCLT or NCLAT is empowered under the Companies Act, 2013.'),
    ('70000000-0012-4000-8000-000000000002'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Why is an Official Liquidator attached to a High Court under the administrative framework of the Ministry of Corporate Affairs (MCA)?', 'To register new trademarks for listed companies', 'To assist the Court in the winding-up proceedings of companies ordered to be wound up by the High Court/Tribunal', 'To conduct annual statutory audits of all private companies', 'To regulate Mutual Funds and Venture Capital Funds in Mumbai', 'B', 'Chapter 12 (Textbook p. 174, Official Liquidators under MCA) states that Official Liquidators are officers appointed by the Central Government and attached to High Courts. Their function is to aid the Court in conducting the orderly winding-up (liquidation) of companies under statutory supervision.'),
    ('70000000-0012-4000-8000-000000000003'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Which statutory authority must the Registrar of Companies (ROC) approach if there is reasonable ground to believe that books and papers of a company are likely to be destroyed, mutilated, or falsified?', 'The Special Court', 'The Reserve Bank of India', 'The Institute of Company Secretaries of India', 'The Competition Commission of India', 'A', 'Chapter 12 (Textbook p. 175, Functions of ROC) specifies that where the Registrar has reasonable grounds to believe that books or papers of a company or KMP are likely to be destroyed, altered, falsified, or secreted, the ROC can apply to a Special Court for an order to enter premises and seize those records.'),
    ('70000000-0012-4000-8000-000000000004'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'While filing Form SH-7 on the MCA portal to report an alteration of share capital, the Company Secretary of Sunrise Limited faces a technical error after fee payment and receives an SRN (Service Request Number) on the challan. Whom should the Secretary address the formal grievance letter to?', 'The Official Liquidator at the Bombay High Court', 'The Web Information Manager, Ministry of Corporate Affairs (New Delhi), citing the SRN and date of challan', 'The SEBI Adjudicating Officer, Bandra-Kurla Complex', 'The Chairman of the National Financial Reporting Authority (NFRA)', 'B', 'In Chapter 12 (Textbook p. 179, Specimen Letter: Making an application to MCA regarding technical problem in filing Form SH-7), Sunrise Limited addresses the complaint to the Web Information Manager, Ministry of Corporate Affairs, Shastri Bhawan, New Delhi, clearly quoting the Service Request Number (SRN) and challan date.'),
    ('70000000-0012-4000-8000-000000000005'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'When Sunrise Limited sends a written clarification to an investor resolving a complaint regarding delayed share certificates, how must the Secretary dispatch it as demonstrated in Chapter 12 to prove compliance to securities regulators?', 'By ordinary book-post without keeping any dispatch record', 'By Registered Post A.D. directly to the complainant investor with a copy (C.C.) marked to SEBI', 'By verbally informing the Regional Director in Shillong', 'By publishing a full-page notice in the Gazette of India', 'B', 'Chapter 12 (Textbook p. 180, Specimen Letter: Reply to a letter of complaint by an investor - Sunrise Limited) shows the letter is sent via Registered Post A.D. directly to the investor and carries a "C.C. to Securities and Exchange Board of India (SEBI)" so the regulator receives documented proof of timely redressal.'),
    ('70000000-0012-4000-8000-000000000006'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Which set of FIVE legislative enactments is directly administered by the Ministry of Corporate Affairs (MCA) as listed in Chapter 12?', 'Companies Act 2013, Partnership Act 1932, Limited Liability Partnership Act 2008, Competition Act 2002, and Societies Registration Act 1860', 'Companies Act 2013, Banking Regulation Act 1949, RBI Act 1934, SEBI Act 1992, and Income Tax Act 1961', 'Companies Act 2013, Indian Contract Act 1872, Factories Act 1948, FEMA 1999, and GST Act 2017', 'Companies Act 2013, Negotiable Instruments Act 1881, Copyright Act 1957, Insolvency Code 2016, and Consumer Protection Act 2019', 'A', 'Chapter 12 (Textbook p. 173, Ministry of Corporate Affairs - MCA) explicitly lists five Acts administered by the MCA: (1) Companies Act, 2013, (2) Partnership Act, 1932, (3) Limited Liability Partnership (LLP) Act, 2008, (4) Competition Act, 2002, and (5) Societies Registration Act, 1860-alongside supervising ICAI, ICSI, and the Institute of Cost Accountants of India.'),
    ('70000000-0012-4000-8000-000000000007'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'When an application or document is filed by a company with the Registrar of Companies (ROC), within how many days must the ROC decide on or reply to the application?', 'Within 7 days', 'Within 15 days', 'Within 30 days', 'Within 90 days', 'C', 'Chapter 12 (Textbook p. 175, Functions of ROC) specifically states that the Registrar of Companies must decide on an application filed by a company within 30 days. Additionally, NCLT is required to dispose of every application/petition presented before it within 3 months (Textbook p. 176).'),
    ('70000000-0012-4000-8000-000000000008'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Consider the following two statements regarding the National Company Law Tribunal (NCLT) and NCLAT in Chapter 12:
Statement 1: Every NCLT Bench normally comprises two members-one Judicial Member and one Technical Member-and currently there are 15 Benches with the Principal Bench in New Delhi.
Statement 2: Under the Specimen Petition to NCLT for extending time for repayment of public deposits, the petition must be submitted in two sets along with the Board Resolution and Fee Challan.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Chapter 12 accurately. Textbook p. 176 notes that NCLT has 15 Benches (Principal Bench at New Delhi) with each Bench consisting of 1 Judicial Member and 1 Technical Member. Textbook p. 181 (Specimen Petition to NCLT) specifies submitting the petition in two sets enclosed with the Board Resolution and prescribed Fee Challan.'),
    ('70000000-0012-4000-8000-000000000009'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Besides orders of the National Company Law Tribunal (NCLT), which three statutory authorities'' orders fall under the appellate jurisdiction of the National Company Law Appellate Tribunal (NCLAT)?', 'SEBI, Reserve Bank of India (RBI), and CBDT', 'National Financial Reporting Authority (NFRA), Insolvency and Bankruptcy Board of India (IBBI), and Competition Commission of India (CCI)', 'Registrar of Companies (ROC), Special Court, and Official Liquidator', 'ICAI, ICSI, and Central Registration Centre (CRC)', 'B', 'Chapter 12 (Textbook p. 176, National Company Law Appellate Tribunal - NCLAT) explicitly lists four bodies whose orders can be appealed before NCLAT: (1) NCLT, (2) National Financial Reporting Authority (NFRA), (3) Insolvency and Bankruptcy Board of India (IBBI), and (4) Competition Commission of India (CCI).'),
    ('70000000-0012-4000-8000-000000000010'::uuid, 'sp', 'sp-ch12-mcq', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 'Under the Specimen Petition to NCLT in Chapter 12 seeking an extension of time to repay matured public deposits, what is the maximum original statutory tenure mentioned for public deposits and what factual reason triggered the extension request?', 'Maximum tenure of 12 months; triggered by an IT portal error in Form SH-7', 'Maximum tenure of 36 months; triggered by temporary financial difficulties causing inability to repay Rs. 60,00,000 on maturity', 'Maximum tenure of 60 months; triggered by non-receipt of dividends from an overseas subsidiary', 'Maximum tenure of 24 months; triggered by an employee strike delaying AGM accounts', 'B', 'In Chapter 12 (Textbook p. 181, Specimen Petition to NCLT by Sunrise Limited), the company clarifies that it had accepted public deposits worth Rs. 60,00,000 for the maximum permissible period of 36 months. Owing to temporary financial difficulties, it petitions the NCLT to extend the repayment period by 12 months in the depositors'' and company''s interest.')
) as v(id, subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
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
  v.explanation,
  now() - interval '110 seconds'
from (
  values
    ('70000000-0012-4000-8000-000000000001'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 1, 'What is the core institutional role of the National Company Law Tribunal (NCLT) in relation to ordinary Civil Courts under corporate law?', 'It operates as an advisory sub-committee of the Mumbai Stock Exchange', 'It acts as a quasi-judicial body exercising exclusive jurisdiction over corporate disputes, winding up, reconstruction, and oppression/mismanagement-barring Civil Courts', 'It functions solely as an online portal for generating Form SH-7 challans', 'It supervises the day-to-day branch opening of commercial banks', 'B', 'Chapter 12 (Textbook p. 176, National Company Law Tribunal - NCLT) explains that NCLT was constituted in June 2016 as a quasi-judicial body to handle corporate disputes expeditiously. No Civil Court has jurisdiction to entertain matters over which the NCLT or NCLAT is empowered under the Companies Act, 2013.'),
    ('70000000-0012-4000-8000-000000000002'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 2, 'Why is an Official Liquidator attached to a High Court under the administrative framework of the Ministry of Corporate Affairs (MCA)?', 'To register new trademarks for listed companies', 'To assist the Court in the winding-up proceedings of companies ordered to be wound up by the High Court/Tribunal', 'To conduct annual statutory audits of all private companies', 'To regulate Mutual Funds and Venture Capital Funds in Mumbai', 'B', 'Chapter 12 (Textbook p. 174, Official Liquidators under MCA) states that Official Liquidators are officers appointed by the Central Government and attached to High Courts. Their function is to aid the Court in conducting the orderly winding-up (liquidation) of companies under statutory supervision.'),
    ('70000000-0012-4000-8000-000000000003'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 3, 'Which statutory authority must the Registrar of Companies (ROC) approach if there is reasonable ground to believe that books and papers of a company are likely to be destroyed, mutilated, or falsified?', 'The Special Court', 'The Reserve Bank of India', 'The Institute of Company Secretaries of India', 'The Competition Commission of India', 'A', 'Chapter 12 (Textbook p. 175, Functions of ROC) specifies that where the Registrar has reasonable grounds to believe that books or papers of a company or KMP are likely to be destroyed, altered, falsified, or secreted, the ROC can apply to a Special Court for an order to enter premises and seize those records.'),
    ('70000000-0012-4000-8000-000000000004'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 4, 'While filing Form SH-7 on the MCA portal to report an alteration of share capital, the Company Secretary of Sunrise Limited faces a technical error after fee payment and receives an SRN (Service Request Number) on the challan. Whom should the Secretary address the formal grievance letter to?', 'The Official Liquidator at the Bombay High Court', 'The Web Information Manager, Ministry of Corporate Affairs (New Delhi), citing the SRN and date of challan', 'The SEBI Adjudicating Officer, Bandra-Kurla Complex', 'The Chairman of the National Financial Reporting Authority (NFRA)', 'B', 'In Chapter 12 (Textbook p. 179, Specimen Letter: Making an application to MCA regarding technical problem in filing Form SH-7), Sunrise Limited addresses the complaint to the Web Information Manager, Ministry of Corporate Affairs, Shastri Bhawan, New Delhi, clearly quoting the Service Request Number (SRN) and challan date.'),
    ('70000000-0012-4000-8000-000000000005'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 5, 'When Sunrise Limited sends a written clarification to an investor resolving a complaint regarding delayed share certificates, how must the Secretary dispatch it as demonstrated in Chapter 12 to prove compliance to securities regulators?', 'By ordinary book-post without keeping any dispatch record', 'By Registered Post A.D. directly to the complainant investor with a copy (C.C.) marked to SEBI', 'By verbally informing the Regional Director in Shillong', 'By publishing a full-page notice in the Gazette of India', 'B', 'Chapter 12 (Textbook p. 180, Specimen Letter: Reply to a letter of complaint by an investor - Sunrise Limited) shows the letter is sent via Registered Post A.D. directly to the investor and carries a "C.C. to Securities and Exchange Board of India (SEBI)" so the regulator receives documented proof of timely redressal.'),
    ('70000000-0012-4000-8000-000000000006'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 6, 'Which set of FIVE legislative enactments is directly administered by the Ministry of Corporate Affairs (MCA) as listed in Chapter 12?', 'Companies Act 2013, Partnership Act 1932, Limited Liability Partnership Act 2008, Competition Act 2002, and Societies Registration Act 1860', 'Companies Act 2013, Banking Regulation Act 1949, RBI Act 1934, SEBI Act 1992, and Income Tax Act 1961', 'Companies Act 2013, Indian Contract Act 1872, Factories Act 1948, FEMA 1999, and GST Act 2017', 'Companies Act 2013, Negotiable Instruments Act 1881, Copyright Act 1957, Insolvency Code 2016, and Consumer Protection Act 2019', 'A', 'Chapter 12 (Textbook p. 173, Ministry of Corporate Affairs - MCA) explicitly lists five Acts administered by the MCA: (1) Companies Act, 2013, (2) Partnership Act, 1932, (3) Limited Liability Partnership (LLP) Act, 2008, (4) Competition Act, 2002, and (5) Societies Registration Act, 1860-alongside supervising ICAI, ICSI, and the Institute of Cost Accountants of India.'),
    ('70000000-0012-4000-8000-000000000007'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 7, 'When an application or document is filed by a company with the Registrar of Companies (ROC), within how many days must the ROC decide on or reply to the application?', 'Within 7 days', 'Within 15 days', 'Within 30 days', 'Within 90 days', 'C', 'Chapter 12 (Textbook p. 175, Functions of ROC) specifically states that the Registrar of Companies must decide on an application filed by a company within 30 days. Additionally, NCLT is required to dispose of every application/petition presented before it within 3 months (Textbook p. 176).'),
    ('70000000-0012-4000-8000-000000000008'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 8, 'Consider the following two statements regarding the National Company Law Tribunal (NCLT) and NCLAT in Chapter 12:
Statement 1: Every NCLT Bench normally comprises two members-one Judicial Member and one Technical Member-and currently there are 15 Benches with the Principal Bench in New Delhi.
Statement 2: Under the Specimen Petition to NCLT for extending time for repayment of public deposits, the petition must be submitted in two sets along with the Board Resolution and Fee Challan.', 'Only Statement 1 is correct', 'Only Statement 2 is correct', 'Both Statement 1 and Statement 2 are correct', 'Neither Statement 1 nor Statement 2 is correct', 'C', 'Both statements match Chapter 12 accurately. Textbook p. 176 notes that NCLT has 15 Benches (Principal Bench at New Delhi) with each Bench consisting of 1 Judicial Member and 1 Technical Member. Textbook p. 181 (Specimen Petition to NCLT) specifies submitting the petition in two sets enclosed with the Board Resolution and prescribed Fee Challan.'),
    ('70000000-0012-4000-8000-000000000009'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 9, 'Besides orders of the National Company Law Tribunal (NCLT), which three statutory authorities'' orders fall under the appellate jurisdiction of the National Company Law Appellate Tribunal (NCLAT)?', 'SEBI, Reserve Bank of India (RBI), and CBDT', 'National Financial Reporting Authority (NFRA), Insolvency and Bankruptcy Board of India (IBBI), and Competition Commission of India (CCI)', 'Registrar of Companies (ROC), Special Court, and Official Liquidator', 'ICAI, ICSI, and Central Registration Centre (CRC)', 'B', 'Chapter 12 (Textbook p. 176, National Company Law Appellate Tribunal - NCLAT) explicitly lists four bodies whose orders can be appealed before NCLAT: (1) NCLT, (2) National Financial Reporting Authority (NFRA), (3) Insolvency and Bankruptcy Board of India (IBBI), and (4) Competition Commission of India (CCI).'),
    ('70000000-0012-4000-8000-000000000010'::uuid, 'sp-ch12-mcq', 'sp', 'SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)', 10, true, 10, 'Under the Specimen Petition to NCLT in Chapter 12 seeking an extension of time to repay matured public deposits, what is the maximum original statutory tenure mentioned for public deposits and what factual reason triggered the extension request?', 'Maximum tenure of 12 months; triggered by an IT portal error in Form SH-7', 'Maximum tenure of 36 months; triggered by temporary financial difficulties causing inability to repay Rs. 60,00,000 on maturity', 'Maximum tenure of 60 months; triggered by non-receipt of dividends from an overseas subsidiary', 'Maximum tenure of 24 months; triggered by an employee strike delaying AGM accounts', 'B', 'In Chapter 12 (Textbook p. 181, Specimen Petition to NCLT by Sunrise Limited), the company clarifies that it had accepted public deposits worth Rs. 60,00,000 for the maximum permissible period of 36 months. Owing to temporary financial difficulties, it petitions the NCLT to extend the repayment period by 12 months in the depositors'' and company''s interest.')
) as v(id, test_group_id, subject_id, test_title, time_limit_minutes, is_active, question_order, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_questions existing
  where existing.test_group_id = v.test_group_id
)
on conflict (id) do nothing;

commit;
