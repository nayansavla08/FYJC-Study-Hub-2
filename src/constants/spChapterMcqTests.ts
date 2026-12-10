export interface SpSeedMcqQuestion {
  uuid: string;
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  explanation: string;
}

export interface SpSeedMcqTest {
  testGroupId: string;
  subjectId: 'sp';
  chapterNumber: number;
  chapterName: string;
  testTitle: string;
  timeLimitMinutes: 10;
  totalMarks: 10;
  negativeMarking: false;
  maxAttempts: 1;
  questions: SpSeedMcqQuestion[];
}

export const SP_CHAPTER_MCQ_TESTS: readonly SpSeedMcqTest[] = [
  {
    "testGroupId": "sp-ch7-mcq",
    "subjectId": "sp",
    "chapterNumber": 7,
    "chapterName": "Company Meetings - I",
    "testTitle": "SP - Chapter 7: Company Meetings - I (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0007-4000-8000-000000000001",
        "question": "Why is it essential to arrange routine and non-controversial items before debatable items when drafting the Agenda of a company meeting?",
        "options": [
          "So that the Registrar of Companies can waive the quorum requirement",
          "So that routine business is completed smoothly before members lose time or patience on heated debates",
          "Because Section 118 prohibits recording routine items after contentious resolutions",
          "Because proxies are only permitted to speak during the final hour of a meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 7 (Textbook p. 106, Importance & Guidelines for Preparing Agenda) explains that routine and non-controversial items should always be placed first, with debatable matters kept last. This ensures essential routine business gets transacted efficiently before lengthy arguments consume the meeting time. The agenda is prepared by the Secretary in consultation with the Chairman."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000002",
        "question": "How does a \"Draft Minutes Agenda\" differ from a \"Bare Statement Agenda\" in secretarial practice?",
        "options": [
          "A Draft Minutes Agenda includes space or pre-framed resolution wording ready for quick conversion into minutes, whereas a Bare Statement Agenda lists items briefly",
          "A Draft Minutes Agenda is legally valid without the Chairman's signature, whereas a Bare Statement Agenda must be filed with the MCA",
          "A Bare Statement Agenda is meant solely for Board Meetings, whereas a Draft Minutes Agenda is barred from AGMs",
          "A Draft Minutes Agenda replaces the statutory Notice under Section 101"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 7 (Textbook p. 106, Types of Agenda) classifies agendas into two forms: Bare Statement Agenda and Draft Minutes Agenda. A Bare Statement Agenda briefly outlines items so members know what will be discussed, while a Draft Minutes Agenda provides detailed wording with space so the Secretary can easily convert it into official minutes after the meeting."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000003",
        "question": "What is the core legal consequence of an \"Explanatory Statement\" required under Section 102 of the Companies Act, 2013?",
        "options": [
          "It explains every ordinary business item such as declaration of dividend and appointment of auditors",
          "It discloses material facts and nature of concern/interest of directors or KMP for every item of Special Business",
          "It allows an individual member to bypass the 48-hour deadline for depositing proxy forms",
          "It converts an Ordinary Resolution into a Special Resolution automatically"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "As stated in Chapter 7 (Textbook p. 104, Contents of Notice), whenever Special Business is transacted at a General Meeting, an Explanatory Statement under Section 102 must accompany the notice. It sets out all material facts and any financial or other interest of directors, managers, or Key Managerial Personnel so shareholders can take an informed voting decision."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000004",
        "question": "Meera is the Company Secretary of Kaveri Textiles Ltd., a public listed company with 3,400 members on its Register of Members. On the day of the Annual General Meeting, 12 members are personally present and 4 proxies have signed the attendance register. Can the Chairman legally commence the meeting?",
        "options": [
          "Yes, because 12 members plus 4 proxies total 16 attendees, exceeding the threshold of 15",
          "No, because for 1,001 to 5,000 members the minimum quorum is 15 members personally present, and proxies are excluded",
          "Yes, because a public company only requires 5 members personally present regardless of total membership",
          "No, because a company with over 3,000 members requires at least 30 members personally present"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Under Section 103 of the Companies Act, 2013 (Chapter 7, Textbook p. 107), a public company having more than 1,000 but up to 5,000 members requires 15 members personally present as quorum. Proxies are NOT counted when determining quorum. Since only 12 members are personally present (short of 15), the meeting lacks quorum and cannot validly commence."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000005",
        "question": "During a heated debate at the General Meeting of Sahyadri Steel Ltd., a shareholder rises and interrupts the speaker, pointing out that the topic under discussion goes beyond the scope of the notice and violates the Articles of Association. Which procedural mechanism has this shareholder invoked, and whose decision settles it?",
        "options": [
          "Substantive Motion; settled by a show of hands under Section 107",
          "Closure Motion; settled by the Company Secretary",
          "Point of Order; the Chairman's ruling on it is final and binding",
          "Previous Question Motion; settled by postal ballot"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Chapter 7 (Textbook p. 110, Point of Order) states that any member can raise a Point of Order when an irregularity occurs-such as breach of rules, absence of quorum, misbehaviour, or improper scope of debate. Discussion on the main motion halts immediately while the Chairman decides the Point of Order, and the Chairman's ruling is final and binding."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000006",
        "question": "Under Section 105 of the Companies Act, 2013, how many days' advance written notice must a member give to the company to inspect proxies lodged for a General Meeting?",
        "options": [
          "At least 24 hours before the meeting",
          "Not less than 3 days before the meeting",
          "At least 7 clear days before the meeting",
          "Not less than 14 days before the meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 7 (Textbook p. 108, Legal Provisions regarding Proxy) specifies that any member entitled to attend and vote can inspect proxy forms lodged with the company during business hours, starting 24 hours before the meeting until its conclusion, provided the member gives not less than 3 days' notice in writing to the company."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000007",
        "question": "Which tense must a Company Secretary strictly follow while drafting official Resolutions versus recording official Minutes of a meeting?",
        "options": [
          "Past tense for Resolutions and Future tense for Minutes",
          "Present tense for Resolutions and Past tense for Minutes",
          "Future tense for both Resolutions and Minutes",
          "Present tense for both Agenda and Minutes"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 7 (Textbook p. 114, Distinction between Resolution and Minutes, and p. 115) explicitly contrasts their grammatical style: Resolutions express formal decisions taken at the meeting and are always written in the present tense, whereas Minutes record the actual proceedings that took place and are written in the past tense (while Agenda is in future tense)."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000008",
        "question": "Consider the following two statements regarding Special Notice under Section 115 of the Companies Act, 2013:\nStatement 1: A mover must give at least 14 days' notice of intention to move a Special Notice resolution to the company before the meeting.\nStatement 2: Special Notice is required for removing a director before expiry of their term or appointing an auditor other than a retiring auditor.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Chapter 7 (Textbook p. 113, Special Notice u/s 115) lays down both rules accurately. A member intending to move such a resolution must give notice to the company at least 14 days prior to the meeting (and the company then notifies members at least 7 days before). It applies specifically to removing a director or replacing a retiring auditor."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000009",
        "question": "Which of the following accurately captures the difference in effect when a \"Previous Question\" motion is carried versus when a \"Previous Question\" motion is lost?",
        "options": [
          "If carried, the main motion is immediately voted upon; if lost, the main motion is dropped permanently",
          "If carried, the main motion is dropped without being put to vote; if lost, the main motion is immediately put to vote without further debate",
          "If carried, the meeting itself is adjourned sine die; if lost, the Chairman uses a casting vote",
          "Whether carried or lost, it merely defers debate to the next Annual General Meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "In Chapter 7 (Textbook p. 110, Formal Motions), the \"Previous Question\" motion is framed as \"That the question be not now put\" to stop discussion on an undesirable main motion. If this motion is carried, the main motion is dropped immediately; if it is lost (defeated), the main motion must be put to vote at once without further debate."
      },
      {
        "uuid": "70000000-0007-4000-8000-000000000010",
        "question": "Identify the incorrect pairing of statutory Sections and Secretarial Procedures from Chapter 7 of the Maharashtra Board Textbook:",
        "options": [
          "Section 172(2) - Entitlement of Auditor, members, and legal representatives of deceased members to receive notice",
          "Section 117 - Filing specified resolutions (such as MD appointment/re-appointment) with ROC within 30 days",
          "Section 119 - Right of a member to inspect General Meeting Minute Books at the registered office",
          "Section 104 - Mandatory electronic voting for all private companies with more than 2 directors"
        ],
        "correctAnswer": "D",
        "correctIndex": 3,
        "difficulty": "Hard",
        "explanation": "Chapter 7 (Textbook p. 107) links Section 104 to the appointment/election of the Chairman of a meeting, whereas electronic voting is governed by Section 108 (Textbook p. 111) and applies to prescribed listed/large companies, not all private companies with more than 2 directors. Sections 172(2), 117, and 119 are correctly paired with Notice recipients, Registration of Resolutions, and Inspection of Minutes."
      }
    ]
  },
  {
    "testGroupId": "sp-ch8-mcq",
    "subjectId": "sp",
    "chapterNumber": 8,
    "chapterName": "Company Meetings - II",
    "testTitle": "SP - Chapter 8: Company Meetings - II (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0008-4000-8000-000000000001",
        "question": "Why does Section 48 of the Companies Act, 2013 provide for convening a separate \"Class Meeting\" of shareholders?",
        "options": [
          "To approve the routine annual dividend declared on equity shares every year",
          "To obtain the consent of a specific class of shareholders (such as preference shareholders) when the company proposes to vary their attached rights",
          "To audit the quarterly financial statements before Board approval",
          "To exempt a One Person Company from holding its first Board Meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 8 (Textbook p. 124, Class Meeting) explains that a Class Meeting is a meeting of a particular class of shareholders (for example, Preference Shareholders) called under Section 48 whenever the company wants to alter or modify the special rights attached to that class. Approval requires passing a Special Resolution at that Class Meeting."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000002",
        "question": "Which statutory principle governs how \"interested directors\" and fractional numbers are treated while computing Quorum for a Board Meeting under Section 174?",
        "options": [
          "Interested directors are counted in quorum, and any fraction is rounded down to the nearest whole number",
          "Interested directors are excluded from quorum for that item, and any fraction (such as 1/3 of 4 = 1.33) is rounded up as one",
          "Interested directors enjoy a double vote to ensure quorum is always complete",
          "Quorum for a Board Meeting is fixed at 5 directors regardless of Board strength"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 8 (Textbook p. 127, Quorum for Board Meeting) states that quorum is 1/3rd of the total strength of the Board or 2 directors, whichever is higher, with any fraction rounded off as one. Crucially, directors who are personally interested in a contract or arrangement to be discussed are excluded when calculating quorum for that matter."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000003",
        "question": "Which of the following entities is completely exempted from the statutory requirement of holding an Annual General Meeting (AGM) under Section 96?",
        "options": [
          "A Public Limited Company",
          "A One Person Company (OPC)",
          "A Listed Manufacturing Company",
          "A Government-owned Public Company"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "As stated in Chapter 8 (Textbook p. 122, Legal Provisions regarding AGM), every company-whether public or private-must hold an Annual General Meeting every year EXCEPT a One Person Company (OPC). Since an OPC has only one member, resolutions are entered in the minute book and signed rather than holding a physical AGM."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000004",
        "question": "Shareholders holding 14% of the paid-up equity voting capital of Konkan Shipping Ltd. submit a valid written requisition on 1st June demanding an Extra-Ordinary General Meeting (EOGM) to remove a non-performing director. If the Board of Directors fails to proceed with calling the EOGM within the statutory window, what remedy is available to the requisitionists under Section 100?",
        "options": [
          "They must wait until the next scheduled Annual General Meeting without taking action",
          "They may themselves call and hold the EOGM within 3 months from the date of deposit of the requisition, and the company must reimburse their reasonable expenses",
          "They can convert their shares into preference shares and hold a Creditors Meeting",
          "They must petition the Reserve Bank of India to appoint a new Company Secretary"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Under Section 100 (Chapter 8, Textbook p. 124, EOGM on Requisition of Members), members holding at least 1/10th (10%) of paid-up voting capital can requisition an EOGM, which the Board must call within 21 days and hold within 45 days. If the Board fails to do so, the requisitionists can hold the EOGM themselves within 3 months of depositing the requisition at the company's expense."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000005",
        "question": "Narmada Software (OPC) Pvt. Ltd. was incorporated on 10th January. How must this One Person Company comply with Board Meeting frequency rules under Section 173 after holding its first Board Meeting?",
        "options": [
          "Hold at least 4 Board Meetings every year with a gap not exceeding 120 days",
          "Hold at least 1 Board Meeting in each half of the calendar year with a minimum gap of 90 days between the two meetings",
          "Hold only 1 Board Meeting in five years since an OPC is exempt from AGMs",
          "Hold Board Meetings only when requisitioned by debenture holders"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 8 (Textbook p. 126, Frequency of Board Meetings) specifies a relaxed rule for One Person Companies (OPC), Small Companies, and Dormant Companies: after the first Board Meeting (within 30 days of incorporation), they need to hold at least one Board Meeting in each half of a calendar year, and the gap between two meetings must not be less than 90 days."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000006",
        "question": "Within how many days of the date of incorporation must a newly formed company hold its very first Board Meeting under Section 173(1)?",
        "options": [
          "Within 15 days",
          "Within 30 days",
          "Within 60 days",
          "Within 9 months"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 8 (Textbook p. 126, First Board Meeting) clearly mandates that every company must hold its first Board Meeting within 30 days of the date of its incorporation. Subsequent regular companies must hold at least 4 Board Meetings every year with not more than 120 days between two consecutive meetings."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000007",
        "question": "What is the statutory penalty imposed on an officer of the company whose duty it is to give at least 7 days' notice of a Board Meeting under Section 173(3), if that officer defaults?",
        "options": [
          "Fine of Rs. 5,000",
          "Fine of Rs. 10,000",
          "Penalty of Rs. 25,000",
          "Fine of Rs. 1,00,000 plus Rs. 5,000 per day"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Chapter 8 (Textbook p. 127, Notice of Board Meeting u/s 173(3)) states that at least 7 days' written notice must be given to every director at their registered address, and every officer whose duty it is to give notice and fails to do so is liable to a penalty of Rs. 25,000. (Rs. 1,00,000 plus Rs. 5,000/day applies to AGM default under Section 99, p. 123)."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000008",
        "question": "Read the following two statements regarding Annual General Meeting (AGM) timing and extensions:\nStatement 1: The First AGM must be held within 9 months from the closing of the first financial year, and the Registrar of Companies (ROC) cannot grant any extension for the First AGM.\nStatement 2: Every AGM must be called during business hours (9 a.m. to 6 p.m.) on a day that is not a National Holiday declared by the Central Government.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Both statements match Section 96 rules in Chapter 8 (Textbook pp. 122-123). The First AGM must occur within 9 months of the first financial year closing with zero ROC extension power (though subsequent AGMs within 6 months may be extended up to 3 months by ROC). AGMs must also take place between 9:00 a.m. and 6:00 p.m. on any day except a National Holiday."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000009",
        "question": "When an Annual General Meeting lacks quorum and stands adjourned automatically under Section 103, when and where does the adjourned AGM convene if the Board does not specify otherwise?",
        "options": [
          "Immediately on the following morning at 9:00 a.m. in any metro city chosen by the Secretary",
          "On the same day in the next week at the same time and place, and if that day is a National Holiday, on the next succeeding non-holiday day",
          "After 45 days at the office of the Registrar of Companies",
          "It stands permanently cancelled and the company must skip that year's AGM"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 8 (Textbook p. 123, Adjournment for want of quorum / Section 103) states that if quorum is absent within half an hour, the meeting stands adjourned to the same day in the next week at the same time and place (or as determined by the Board). If the adjourned date falls on a National Holiday, it shifts to the next succeeding day that is not a National Holiday."
      },
      {
        "uuid": "70000000-0008-4000-8000-000000000010",
        "question": "Which of the following combinations of Duties of a Company Secretary regarding an AGM is placed in the correct chronological stage (Before, During, or After the AGM)?",
        "options": [
          "Before AGM: Issuing dividend warrants | During AGM: Publishing notice in newspaper | After AGM: Assisting Chairman with speech",
          "Before AGM: Fixing BM to approve Annual Report & sending AGM notice | During AGM: Noting quorum & reading notice | After AGM: Filing documents with ROC & sending minutes to absent directors/dispatching dividend warrants",
          "Before AGM: Implementing resolutions | During AGM: Preparing Balance Sheet | After AGM: Drafting the Chairman's speech",
          "Before AGM: Disbursing final dividend | During AGM: Filing Form MGT-7 with ROC | After AGM: Printing Notice & Agenda"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 8 (Textbook pp. 128-129, Functions of Secretary regarding AGM) organizes secretarial duties strictly into three stages: Before (fixing BM, printing Annual Report, issuing 21-day notice, preparing Chairman's speech), During (checking attendance/quorum, reading notice, noting proceedings), and After (drafting minutes, implementing resolutions, dispatching dividend warrants, filing statutory returns/resolutions with ROC)."
      }
    ]
  },
  {
    "testGroupId": "sp-ch9-mcq",
    "subjectId": "sp",
    "chapterNumber": 9,
    "chapterName": "Business Communication Skills of Secretary",
    "testTitle": "SP - Chapter 9: Business Communication Skills of Secretary (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0009-4000-8000-000000000001",
        "question": "Why is \"Clarity\" often called the soul of a business letter by business communication authorities in Chapter 9?",
        "options": [
          "Because clear, simple language free from double meanings ensures the reader understands the exact message without confusion",
          "Because it requires printing the letter on coloured glossy paper with four-inch margins",
          "Because clarity allows a Secretary to omit the Inside Address and Date",
          "Because it replaces the need for the Chairman's signature on company minutes"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook p. 142, Essentials of a Good Business Letter) emphasizes that Clarity is the soul of a business letter. The writer must avoid technical jargon, vague phrases, double meanings, and confusing short forms so the message is conveyed plainly, accurately, and without any room for misunderstanding."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000002",
        "question": "What does adopting the \"You attitude\" (Consideration) mean when a Company Secretary drafts correspondence with shareholders or banks?",
        "options": [
          "Addressing the recipient informally by their first name in statutory notices",
          "Writing from the reader's perspective and giving due importance to the reader's interest, convenience, and problems rather than \"I\" or \"We\"",
          "Repeating the word \"You\" at the end of every sentence regardless of tone",
          "Replacing the Complimentary Close with a Postscript (P.S.)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook p. 143, Consideration) explains that Consideration means showing respect for the reader's viewpoint-often termed the \"You attitude\". Instead of focusing selfishly on the writer's company (\"I\" or \"We\"), the Secretary frames the message keeping the recipient's needs, benefits, and problems at the centre."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000003",
        "question": "According to Chapter 9, how does \"Silence\" function within Non-verbal Communication?",
        "options": [
          "Silence is strictly excluded from communication because no spoken words are used",
          "Silence acts as a non-verbal cue capable of expressing agreement, disapproval, hesitation, or respect depending on context",
          "Silence is classified as an external electronic communication medium",
          "Silence serves as permanent documentary evidence in a Court of Law"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook p. 135, Non-verbal Communication) explicitly lists silence alongside body language, facial expressions, eye contact, gestures, and signs as forms of non-verbal communication. Even without spoken or written words, strategic silence communicates clear attitudes such as consent, caution, or displeasure during meetings."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000004",
        "question": "While typing an urgent letter to the bank for Zenith Auto Ltd., an assistant forgets to mention that the cheque leaves were enclosed and adds \"P.S. Please find 2 cancelled cheques enclosed\" below the signature without initials. Which business correspondence rule from Chapter 9 has been violated?",
        "options": [
          "Postscript (P.S.) is strictly prohibited even on non-urgent letters",
          "Postscript should be avoided in formal letters if possible, and if unavoidable, it must be initialed by the signatory-moreover enclosures belong in the Encl. section",
          "Postscript must always be written above the Salutation on the left margin",
          "A Postscript automatically cancels the Reference Number and CIN printed on the Heading"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook p. 142, Additional Parts of a Business Letter) advises avoiding Postscript (P.S.) because it reflects poor planning and carelessness. If an important late point must be added via P.S., the person signing the letter must place their initials next to it; and attachments should be serially listed under \"Encl.\"."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000005",
        "question": "An administrative clerk prints an official company letter on standard A-4 white paper with 0.5-inch margins, folds it randomly into five creases, and stuffs it into an opaque envelope. How should the Secretary instruct the clerk to revise the physical appearance as per Chapter 9?",
        "options": [
          "Switch to A-5 yellow paper with 3-inch margins and 1 fold",
          "Maintain balanced 1.5-inch margins on all four sides of A-4 white paper, fold neatly in 2 to 3 folds, and use a window envelope matching the inside address",
          "Keep 0.5-inch margins so the Reference Number can fit next to the Complimentary Close",
          "Print double-sided with zero paragraph spacing to reduce paper cost"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook p. 143, Physical Appearance of Business Letter) outlines standard professional norms: use clean A-4 white paper, leave roughly 1.5-inch margins on all four sides (top, bottom, left, right) for balanced framing, fold the letter carefully into 2 or 3 neat folds, and prefer window envelopes so the inside address shows cleanly."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000006",
        "question": "In a Company Secretary's business letter layout, what does the Reference Number format \"91/p/2019\" placed on the left side below the Heading signify?",
        "options": [
          "Pin code / Postal zone / Century",
          "Letter Serial Number / Department / Year",
          "Page count / Proxy count / Year",
          "Corporate Identification Number (CIN) / Director DIN / Year"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 9 (Textbook p. 140, Reference Number) illustrates a typical reference number such as \"91/p/2019\" positioned on the left margin below the heading. Here \"91\" denotes the outgoing letter serial number, \"p\" denotes the originating department (e.g., personnel/secretarial), and \"2019\" denotes the year-making future filing and tracing effortless."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000007",
        "question": "In the \"Minutes\" written by a Company Secretary after a company meeting, whose signatures authenticate the recorded proceedings as per Chapter 9?",
        "options": [
          "Only the Company Secretary's signature is needed",
          "Signed by the Chairman and counter-signed by the Secretary",
          "Signed by the Statutory Auditor and the Chief Financial Officer",
          "Signed by any two minority shareholders present at the meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 9 (Textbook p. 144, Minutes) states that minutes are written by the Secretary after the meeting, kept in a separate Minute Book, and serve as authentic legal evidence of decisions taken. They must be signed by the Chairman of the meeting and counter-signed by the Secretary."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000008",
        "question": "Evaluate the following two statements based on Chapter 9:\nStatement 1: The Heading of every official business letter issued by an Indian company must include its Corporate Identification Number (CIN) along with registered office and contact details.\nStatement 2: While addressing a partnership firm in the Inside Address, the courtesy title \"Messer\" or \"M/s\" is used before the firm's name.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Both statements are factual highlights from Chapter 9 (Textbook pp. 139-140). Under Layout of a Business Letter, the Heading (letterhead) carries the company's name, registered office, email/website, and statutory Corporate Identification Number (CIN). For Inside Address courtesy titles, \"Shri/Smt.\" applies to individuals while \"Messer\" (\"M/s\") is used for partnership firms."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000009",
        "question": "Which pair correctly links the bottom-left \"Identification Initials\" and the bottom-right \"Signature\" section of a formal business letter?",
        "options": [
          "Identification Initials show the Chairman and Auditor; Signature makes only the Typist legally responsible",
          "Identification Initials show the Dictator and Typist of the letter; Signature identifies the authorised person who bears legal responsibility for its contents",
          "Identification Initials show the CIN and TAN; Signature is optional when a company stamp is affixed",
          "Identification Initials list the Enclosures; Signature must match the American date format"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 9 (Textbook pp. 141-142) explains both sections distinctly: the Signature (placed below the complimentary close on the right) authenticates the letter and makes the signing officer responsible for its contents. Identification Initials (placed at the bottom left below Encl./C.C.) record the initials of the person who dictated the letter and the typist who typed it."
      },
      {
        "uuid": "70000000-0009-4000-8000-000000000010",
        "question": "Suppose a company wishes to evaluate a proposed factory site in another district before taking a final expansion decision. How does Chapter 9 classify the written report prepared by the Secretary or committee on this site inspection?",
        "options": [
          "A Statutory Report mandated annually by Section 96",
          "A Non-Statutory Report prepared for internal managerial decision-making",
          "A Bare Statement Agenda filed with the SEBI",
          "A Secretarial Audit Report under Section 204"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 9 (Textbook p. 144, Reports) distinguishes between Statutory Reports (mandated under the Companies Act, e.g., Annual Report, Auditors' Report) and Non-Statutory Reports (prepared voluntarily or on Board instructions for internal planning-specifically citing a report on suitability of a site for opening a new branch/plant)."
      }
    ]
  },
  {
    "testGroupId": "sp-ch10-mcq",
    "subjectId": "sp",
    "chapterNumber": 10,
    "chapterName": "Correspondence with Directors",
    "testTitle": "SP - Chapter 10: Correspondence with Directors (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0010-4000-8000-000000000001",
        "question": "Why must a Company Secretary exercise the precaution of \"Initiative\" when corresponding with members of the Board of Directors?",
        "options": [
          "To take final policy decisions on behalf of the Managing Director without Board approval",
          "To proactively remind directors in advance about statutory meetings, compliance deadlines, and important Board procedures",
          "To replace the Chairperson during voting by show of hands",
          "To withhold minutes from directors who were absent from a Board Meeting"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 10 (Textbook p. 150, Precautions to be taken by the Secretary while corresponding with Directors) identifies five core precautions: Prompt Reply, Politeness, Initiative, Accuracy, and Brevity. \"Initiative\" requires the Secretary to proactively alert and remind directors ahead of scheduled Board/General Meetings and statutory obligations."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000002",
        "question": "What is the core governance objective behind Section 184 of the Companies Act, 2013 requiring a director to disclose any personal interest in a contract or arrangement?",
        "options": [
          "To prevent conflicts of interest and ensure the interested director does not participate in Board discussions or voting on that contract",
          "To allow the interested director to fix sole selling agency commissions unilaterally",
          "To grant automatic leave of absence to the interested director for 12 months",
          "To waive the requirement of passing a Board Resolution for related-party appointments"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 10 (Textbook pp. 150, 152, Disclosure of Personal Interest by a Director u/s 184) explains that directors stand in a fiduciary position toward the company. Disclosing direct or indirect personal interest (or that of relatives) prevents conflict of interest, and the interested director must NOT participate in the Board Meeting item concerning that contract."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000003",
        "question": "When a director misses a Board Meeting and requests an update on decisions taken, why does the Secretary send a copy of the \"Draft Minutes\" to that absent director?",
        "options": [
          "To enable the absent director to review resolutions passed, verify accuracy, and offer comments before confirmation",
          "Because sending draft minutes cancels the director's absence under Section 167(1)(b)",
          "Because draft minutes replace the mandatory 7-day notice of the next Board Meeting",
          "Because Section 118(1) requires every shareholder to sign Board minutes"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook pp. 150, 153, Report to a Director who was absent for a Board Meeting u/s 118(1)) notes that every director-including one who could not attend-has a right to be informed of Board proceedings. Sending the draft minutes within 15 days enables the absent director to stay updated on key resolutions and offer observations before confirmation."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000004",
        "question": "Mr. Atul N. Shah is a director of Diamond Co. Ltd. The company plans to appoint Ms. Neelam R. Shah, his relative, as its sole selling agent at an upcoming Board Meeting. Acting on the Chairman's instructions, what specific compliance action must the Company Secretary request from Mr. Shah in the letter?",
        "options": [
          "Submit his resignation immediately before the AGM",
          "Disclose the nature of his concern or interest in writing under Section 184 at the Board Meeting and abstain from participating in that discussion",
          "Open a separate Dividend Account in his personal name",
          "Nominate a proxy to attend the Board Meeting and vote on the sole selling agency contract"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "In the Specimen Letter in Chapter 10 (Textbook p. 152, Diamond Co. Ltd. - Disclosure of Personal Interest), the Secretary reminds Director Mr. Atul N. Shah about the proposed appointment of his relative as sole selling agent, requests formal written disclosure of his interest under Section 184, and confirms he cannot participate in the Board's deliberation on that contract."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000005",
        "question": "Mr. Vikram Desai, a director on the Board of Deccan Foods Ltd., applied in advance for leave of absence due to medical travel and consequently missed ALL four Board Meetings held over a 12-month period. When the Secretary writes to caution him under Section 167(1)(b), what is his legal status?",
        "options": [
          "Safe from disqualification because prior leave of absence was approved by the Chairman",
          "His office as director becomes vacant automatically because Section 167(1)(b) applies whenever a director misses ALL Board Meetings during 12 months, even if leave of absence was granted",
          "Subject only to a Rs. 5,000 fine while retaining his directorship indefinitely",
          "Eligible to count a single telephone call as formal Board Meeting attendance"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook pp. 150, 154, Absenteeism of a Director at Board Meetings u/s 167(1)(b)) emphasizes a crucial strict rule: if a director absents themselves from ALL Board Meetings held during a period of 12 months, WITH OR WITHOUT seeking leave of absence from the Board, their office of director shall vacate."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000006",
        "question": "Under Section 118(1) and Secretarial Standards as illustrated in Chapter 10, within how many days from the conclusion of a Board Meeting should the Secretary circulate the draft minutes to an absent director upon request?",
        "options": [
          "Within 48 hours",
          "Within 7 days",
          "Within 15 days",
          "Within 45 days"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Easy",
        "explanation": "Chapter 10 (Textbook pp. 150, 153, Specimen Letter: Report to a Director who was absent for the Board Meeting) highlights that draft minutes of the Board Meeting are sent to all directors-including an absent director requesting a report-within 15 days from the date of the meeting so they can review the resolutions passed."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000007",
        "question": "Under whose specific instruction does the Company Secretary dispatch a formal reminder letter to a director regarding consecutive absences from Board Meetings under Section 167(1)(b)?",
        "options": [
          "The Registrar of Companies (ROC)",
          "The Chairperson of the Board",
          "The Statutory Auditor",
          "The Company's Banker"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 10 (Textbook p. 154, Specimen Letter: Reminding Director about Absenteeism) shows that the Secretary acts under the explicit instruction of the Chairperson (\"As instructed by the Chairperson of our company...\") when alerting a director that missing further Board Meetings within the 12-month window will vacate their office under Section 167(1)(b)."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000008",
        "question": "Consider the following two statements regarding Board Meeting correspondence in Chapter 10:\nStatement 1: The Specimen Notice and Agenda of a Routine Board Meeting may include items such as approving share transfer applications, reviewing financial position, and passing a resolution to open a Dividend Account.\nStatement 2: Because Directors are busy executives, Accuracy and Brevity require the Secretary to present exact facts concisely without lengthy irrelevant wording.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Both statements match Chapter 10 accurately. On Textbook p. 151 (Specimen Notice & Agenda of Routine Board Meeting), agenda items specifically include confirmation of previous minutes, share transfer applications, reviewing financial position, and opening a Dividend Account with the bank. On p. 150, Accuracy and Brevity are emphasized because directors have limited time."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000009",
        "question": "Compare \"Prompt Reply\" and \"Politeness\" in secretarial correspondence with directors: which statement best reflects the Secretary's statutory position relative to Directors?",
        "options": [
          "The Secretary acts as a superior authority over the Board and enforces disciplinary fines directly",
          "Directors hold supreme policy-making authority as elected representatives; therefore, the Secretary-as an administrative and compliance officer-must respond immediately without delay and maintain utmost courtesy even when conveying sensitive reminders",
          "The Secretary only needs to reply promptly to the Managing Director, not to independent or non-executive directors",
          "Politeness allows the Secretary to omit statutory section numbers such as Section 167(1)(b) or Section 184 from director letters"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 10 (Textbook pp. 149-150) underscores that while Directors are the elected representatives managing policy, the Secretary coordinates all Board business. Even when issuing delicate reminders like Section 184 conflict disclosures or Section 167(1)(b) absenteeism notices, the Secretary must combine promptness with respectful, tactful language and exact legal references."
      },
      {
        "uuid": "70000000-0010-4000-8000-000000000010",
        "question": "Which of the following is NOT one of the four specific circumstances of Secretarial Correspondence with Directors covered in Chapter 10 of the textbook?",
        "options": [
          "Notice and Agenda of a Routine Board Meeting",
          "Disclosure of personal interest by a director under Section 184",
          "Requesting a director to personally guarantee the company's Letter of Credit with a foreign supplier",
          "Sending a report/draft minutes to a director absent from a Board Meeting and reminding a director about absenteeism"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Chapter 10 (Textbook pp. 150-154) covers precisely four circumstances of correspondence with directors: (1) Notice & Agenda of Routine Board Meeting, (2) Disclosure of personal interest (Sec 184), (3) Report to an absent director (Sec 118(1)), and (4) Reminder on absenteeism (Sec 167(1)(b)). Letter of Credit requests belong to Correspondence with Banks in Chapter 11."
      }
    ]
  },
  {
    "testGroupId": "sp-ch11-mcq",
    "subjectId": "sp",
    "chapterNumber": 11,
    "chapterName": "Correspondence with Banks",
    "testTitle": "SP - Chapter 11: Correspondence with Banks (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0011-4000-8000-000000000001",
        "question": "How does a commercial bank generate its core profit margin while performing its two primary functions of accepting deposits and granting loans?",
        "options": [
          "By charging a higher rate of interest on loans and advances than the rate of interest paid on deposits",
          "By paying higher interest on Current Accounts than on Long-term Loans",
          "By charging interest on the total sanctioned Cash Credit limit even when zero rupees are withdrawn",
          "By collecting stamp duty on every Bill of Exchange discounted"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 11 (Textbook p. 159, Primary Functions of a Bank) explains that a bank accepts deposits from savers at a lower rate of interest and lends those funds to borrowers at a higher rate of interest. The difference (spread) between the lending interest earned and deposit interest paid constitutes the bank's primary profit."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000002",
        "question": "What key difference separates \"Advances\" (like Overdraft and Cash Credit) from \"Term Loans\" in how interest is charged to a corporate borrower?",
        "options": [
          "In Term Loans, interest is charged only on daily peak balances; in Advances, interest is charged on the entire sanctioned ceiling",
          "Term Loans credit the full loan amount to the borrower's account and charge interest on the whole loan, whereas Advances charge interest ONLY on the actual amount withdrawn",
          "Advances are available exclusively for periods above 5 years, whereas Term Loans are repayable on demand",
          "Term Loans require no collateral security, whereas Advances prohibit any security such as FDRs or stock"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 11 (Textbook p. 160, Granting Loans and Advances) clearly distinguishes Loans from Advances: a Term Loan (short, medium, or long term) is credited to the borrower's loan account and interest runs on the full amount, whereas in Advances (Overdraft, Cash Credit), interest is charged strictly on the actual amount withdrawn-not on the total sanctioned limit."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000003",
        "question": "What is the essential purpose of a \"Letter of Credit (LC)\" issued by an importer's bank to a foreign exporter?",
        "options": [
          "It allows the company to stop payment on a lost bearer cheque",
          "It provides a bank guarantee on the buyer's behalf assuring the foreign seller of payment upon fulfilling agreed shipping terms",
          "It converts the importer's Current Account into a Recurring Deposit Account",
          "It enables an employee to deposit monthly salary savings through a passbook"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 11 (Textbook pp. 162, 168, Letter of Credit) explains that in foreign trade, an unknown buyer faces trust barriers. A Letter of Credit is a guarantee given by the importer's bank to the overseas supplier assuring that payment will be honoured on compliance with contract conditions (such as Platinum Co. Ltd.'s 80,00,000 Yen LC against FDR)."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000004",
        "question": "A newly incorporated public company sends a letter to its bank requesting immediate Stop Payment of a misplaced cheque dated 12th August. Which mandatory set of particulars MUST the Secretary include in the letter so the bank can act without delay?",
        "options": [
          "Only the company's CIN and the name of the Company Secretary",
          "Account number, cheque number, date of issue, exact amount, and name of the payee",
          "Copies of the Memorandum of Association, TAN card, and audited Balance Sheet",
          "Only the date of the last Annual General Meeting and the cheque book serial cover"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "In the Specimen Letter for \"Stop Payment of Cheque\" in Chapter 11 (Textbook p. 166, Platinum Co. Ltd.), the Secretary clearly mentions five critical identifiers: the Current Account number, the exact Cheque Number, Date of the cheque, Amount (Rs. 70,000 in the specimen), and Payee's name-and asks the bank to confirm action taken."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000005",
        "question": "A textile company needs flexible working capital for 6 months against its inventory of cotton yarn and finished fabric rather than an existing fixed deposit. Which credit facility and security arrangement from Chapter 11 matches this need?",
        "options": [
          "Cash Credit opened as a separate account against pledge or hypothecation of stock of raw material and finished goods",
          "Long-term Loan for more than 5 years against a Safe Deposit Vault locker key",
          "Recurring Deposit Account linked to a Depository Participant",
          "Savings Account overdraft secured exclusively by a salary slip"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 11 (Textbook p. 161, Cash Credit) describes Cash Credit as an important working-capital advance extended through a separate Cash Credit account against tangible current-asset securities such as stock of raw materials and finished goods. Interest is charged only on the sum actually drawn from the Cash Credit account."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000006",
        "question": "Which statutory section of the Banking Regulation Act, 1949 defines \"Banking\" as accepting deposits of money from the public for lending or investment, repayable on demand or otherwise, and withdrawable by cheque, draft, order, or otherwise?",
        "options": [
          "Section 5(1)(b) of the Banking Regulation Act, 1949",
          "Section 173(3) of the Companies Act, 2013",
          "Section 48 of the Reserve Bank of India Act, 1934",
          "Section 184 of the Negotiable Instruments Act, 1881"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 11 (Textbook p. 158, Definition of Bank) cites Section 5(1)(b) of the Banking Regulation Act, 1949 for the legal definition of \"Banking\", and Section 5(c) of the same Act for defining a \"Banking Company\" as any company which transacts the business of banking in India."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000007",
        "question": "How does the interest rate on a Recurring Deposit Account compare with Savings Deposits and Fixed Deposits according to Chapter 11?",
        "options": [
          "Lower than a Current Account and zero on maturity",
          "Higher than a Savings Deposit but lower than a Fixed Deposit",
          "Higher than a Long-term Loan and equal to Call Loans",
          "Always identical to a Savings Deposit rate"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 11 (Textbook p. 160, Recurring Deposit) states that a Recurring Deposit encourages regular monthly savings of a fixed amount over a chosen period (such as 1 to 10 years), and its rate of interest is higher than that offered on a Savings Account while remaining lower than a Fixed Deposit (FDR)."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000008",
        "question": "Evaluate the following two statements regarding a company opening a Current Account as per the Specimen Letter in Chapter 11:\nStatement 1: The application is accompanied by 8 enclosures, including certified copies of the MOA, AOA, Certificate of Incorporation, Board Resolution, PAN & TAN cards, and a Specimen Signature Card.\nStatement 2: In Platinum Co. Ltd.'s Board Resolution specimen, the Current Account is operated jointly by any two Directors along with the Company Secretary, accompanied by an initial cash deposit.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Chapter 11 (Textbook pp. 164-165, Specimen Letter: Requesting a Bank to open a Current Account) lists all 8 enclosures-Application Form, Board Resolution, MOA, AOA, Certificate of Incorporation, List of Directors, Specimen Signature Card, and PAN/TAN copies-and specifically notes operation by two Directors and the Company Secretary along with an initial deposit of Rs. 3,000."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000009",
        "question": "How does Chapter 11 distinguish a bank's \"Agency Functions\" from its \"General Utility Functions\" when serving corporate clients?",
        "options": [
          "Acting as Depository Participant (DP) and Banker to the Issue are Agency Functions, whereas Safe Deposit Vaults, Letter of Credit, and RTGS/NEFT are Utility Functions",
          "Safe Deposit Vaults and Travellers Cheques are Agency Functions, whereas Acting as Executor and Trustee are Utility Functions",
          "Accepting Fixed Deposits is an Agency Function, whereas Cash Credit is a Utility Function",
          "Issuing Status Reports is an Agency Function, whereas buying/selling shares as a DP is a Primary Function"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Hard",
        "explanation": "Chapter 11 (Textbook pp. 161-162, Secondary Functions of Commercial Banks) groups Secondary Functions into Agency Functions (periodic payments, cheque collection, acting as Depository Participant/D.P., Banker to the Issue / Lead Manager, Trustee/Executor) and Utility Functions (Safe deposit vaults/lockers, Letter of Credit, Forex, Status Report, Travellers Cheques, RTGS/NEFT/ECS/NACH)."
      },
      {
        "uuid": "70000000-0011-4000-8000-000000000010",
        "question": "In the \"Precautions to be taken by the Secretary while corresponding with Banks\", why is \"Secrecy\" listed as a vital precaution?",
        "options": [
          "Because the Secretary must conceal the company's PAN and MOA from its own bank",
          "Because confidential internal company matters and financial figures should not be unnecessarily leaked or exposed while framing routine bank correspondence",
          "Because the Secretary is prohibited from disclosing the payee name when stopping a cheque",
          "Because bank letters must never carry the company's official CIN or address"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 11 (Textbook p. 163, Precautions in Correspondence with Banks) highlights Secrecy alongside Prompt Reply, Courtesy, Clarity, Accuracy, Brevity, and Legal Procedure. While providing accurate facts required by the bank, the Secretary must ensure sensitive confidential information of the company is safeguarded and never loosely divulged."
      }
    ]
  },
  {
    "testGroupId": "sp-ch12-mcq",
    "subjectId": "sp",
    "chapterNumber": 12,
    "chapterName": "Correspondence with Statutory Authorities",
    "testTitle": "SP - Chapter 12: Correspondence with Statutory Authorities (MCQ Test)",
    "timeLimitMinutes": 10,
    "totalMarks": 10,
    "negativeMarking": false,
    "maxAttempts": 1,
    "questions": [
      {
        "uuid": "70000000-0012-4000-8000-000000000001",
        "question": "What is the core institutional role of the National Company Law Tribunal (NCLT) in relation to ordinary Civil Courts under corporate law?",
        "options": [
          "It operates as an advisory sub-committee of the Mumbai Stock Exchange",
          "It acts as a quasi-judicial body exercising exclusive jurisdiction over corporate disputes, winding up, reconstruction, and oppression/mismanagement-barring Civil Courts",
          "It functions solely as an online portal for generating Form SH-7 challans",
          "It supervises the day-to-day branch opening of commercial banks"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 12 (Textbook p. 176, National Company Law Tribunal - NCLT) explains that NCLT was constituted in June 2016 as a quasi-judicial body to handle corporate disputes expeditiously. No Civil Court has jurisdiction to entertain matters over which the NCLT or NCLAT is empowered under the Companies Act, 2013."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000002",
        "question": "Why is an Official Liquidator attached to a High Court under the administrative framework of the Ministry of Corporate Affairs (MCA)?",
        "options": [
          "To register new trademarks for listed companies",
          "To assist the Court in the winding-up proceedings of companies ordered to be wound up by the High Court/Tribunal",
          "To conduct annual statutory audits of all private companies",
          "To regulate Mutual Funds and Venture Capital Funds in Mumbai"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Easy",
        "explanation": "Chapter 12 (Textbook p. 174, Official Liquidators under MCA) states that Official Liquidators are officers appointed by the Central Government and attached to High Courts. Their function is to aid the Court in conducting the orderly winding-up (liquidation) of companies under statutory supervision."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000003",
        "question": "Which statutory authority must the Registrar of Companies (ROC) approach if there is reasonable ground to believe that books and papers of a company are likely to be destroyed, mutilated, or falsified?",
        "options": [
          "The Special Court",
          "The Reserve Bank of India",
          "The Institute of Company Secretaries of India",
          "The Competition Commission of India"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Medium",
        "explanation": "Chapter 12 (Textbook p. 175, Functions of ROC) specifies that where the Registrar has reasonable grounds to believe that books or papers of a company or KMP are likely to be destroyed, altered, falsified, or secreted, the ROC can apply to a Special Court for an order to enter premises and seize those records."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000004",
        "question": "While filing Form SH-7 on the MCA portal to report an alteration of share capital, the Company Secretary of Sunrise Limited faces a technical error after fee payment and receives an SRN (Service Request Number) on the challan. Whom should the Secretary address the formal grievance letter to?",
        "options": [
          "The Official Liquidator at the Bombay High Court",
          "The Web Information Manager, Ministry of Corporate Affairs (New Delhi), citing the SRN and date of challan",
          "The SEBI Adjudicating Officer, Bandra-Kurla Complex",
          "The Chairman of the National Financial Reporting Authority (NFRA)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "In Chapter 12 (Textbook p. 179, Specimen Letter: Making an application to MCA regarding technical problem in filing Form SH-7), Sunrise Limited addresses the complaint to the Web Information Manager, Ministry of Corporate Affairs, Shastri Bhawan, New Delhi, clearly quoting the Service Request Number (SRN) and challan date."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000005",
        "question": "When Sunrise Limited sends a written clarification to an investor resolving a complaint regarding delayed share certificates, how must the Secretary dispatch it as demonstrated in Chapter 12 to prove compliance to securities regulators?",
        "options": [
          "By ordinary book-post without keeping any dispatch record",
          "By Registered Post A.D. directly to the complainant investor with a copy (C.C.) marked to SEBI",
          "By verbally informing the Regional Director in Shillong",
          "By publishing a full-page notice in the Gazette of India"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Medium",
        "explanation": "Chapter 12 (Textbook p. 180, Specimen Letter: Reply to a letter of complaint by an investor - Sunrise Limited) shows the letter is sent via Registered Post A.D. directly to the investor and carries a \"C.C. to Securities and Exchange Board of India (SEBI)\" so the regulator receives documented proof of timely redressal."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000006",
        "question": "Which set of FIVE legislative enactments is directly administered by the Ministry of Corporate Affairs (MCA) as listed in Chapter 12?",
        "options": [
          "Companies Act 2013, Partnership Act 1932, Limited Liability Partnership Act 2008, Competition Act 2002, and Societies Registration Act 1860",
          "Companies Act 2013, Banking Regulation Act 1949, RBI Act 1934, SEBI Act 1992, and Income Tax Act 1961",
          "Companies Act 2013, Indian Contract Act 1872, Factories Act 1948, FEMA 1999, and GST Act 2017",
          "Companies Act 2013, Negotiable Instruments Act 1881, Copyright Act 1957, Insolvency Code 2016, and Consumer Protection Act 2019"
        ],
        "correctAnswer": "A",
        "correctIndex": 0,
        "difficulty": "Easy",
        "explanation": "Chapter 12 (Textbook p. 173, Ministry of Corporate Affairs - MCA) explicitly lists five Acts administered by the MCA: (1) Companies Act, 2013, (2) Partnership Act, 1932, (3) Limited Liability Partnership (LLP) Act, 2008, (4) Competition Act, 2002, and (5) Societies Registration Act, 1860-alongside supervising ICAI, ICSI, and the Institute of Cost Accountants of India."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000007",
        "question": "When an application or document is filed by a company with the Registrar of Companies (ROC), within how many days must the ROC decide on or reply to the application?",
        "options": [
          "Within 7 days",
          "Within 15 days",
          "Within 30 days",
          "Within 90 days"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Medium",
        "explanation": "Chapter 12 (Textbook p. 175, Functions of ROC) specifically states that the Registrar of Companies must decide on an application filed by a company within 30 days. Additionally, NCLT is required to dispose of every application/petition presented before it within 3 months (Textbook p. 176)."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000008",
        "question": "Consider the following two statements regarding the National Company Law Tribunal (NCLT) and NCLAT in Chapter 12:\nStatement 1: Every NCLT Bench normally comprises two members-one Judicial Member and one Technical Member-and currently there are 15 Benches with the Principal Bench in New Delhi.\nStatement 2: Under the Specimen Petition to NCLT for extending time for repayment of public deposits, the petition must be submitted in two sets along with the Board Resolution and Fee Challan.",
        "options": [
          "Only Statement 1 is correct",
          "Only Statement 2 is correct",
          "Both Statement 1 and Statement 2 are correct",
          "Neither Statement 1 nor Statement 2 is correct"
        ],
        "correctAnswer": "C",
        "correctIndex": 2,
        "difficulty": "Hard",
        "explanation": "Both statements match Chapter 12 accurately. Textbook p. 176 notes that NCLT has 15 Benches (Principal Bench at New Delhi) with each Bench consisting of 1 Judicial Member and 1 Technical Member. Textbook p. 181 (Specimen Petition to NCLT) specifies submitting the petition in two sets enclosed with the Board Resolution and prescribed Fee Challan."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000009",
        "question": "Besides orders of the National Company Law Tribunal (NCLT), which three statutory authorities' orders fall under the appellate jurisdiction of the National Company Law Appellate Tribunal (NCLAT)?",
        "options": [
          "SEBI, Reserve Bank of India (RBI), and CBDT",
          "National Financial Reporting Authority (NFRA), Insolvency and Bankruptcy Board of India (IBBI), and Competition Commission of India (CCI)",
          "Registrar of Companies (ROC), Special Court, and Official Liquidator",
          "ICAI, ICSI, and Central Registration Centre (CRC)"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "Chapter 12 (Textbook p. 176, National Company Law Appellate Tribunal - NCLAT) explicitly lists four bodies whose orders can be appealed before NCLAT: (1) NCLT, (2) National Financial Reporting Authority (NFRA), (3) Insolvency and Bankruptcy Board of India (IBBI), and (4) Competition Commission of India (CCI)."
      },
      {
        "uuid": "70000000-0012-4000-8000-000000000010",
        "question": "Under the Specimen Petition to NCLT in Chapter 12 seeking an extension of time to repay matured public deposits, what is the maximum original statutory tenure mentioned for public deposits and what factual reason triggered the extension request?",
        "options": [
          "Maximum tenure of 12 months; triggered by an IT portal error in Form SH-7",
          "Maximum tenure of 36 months; triggered by temporary financial difficulties causing inability to repay Rs. 60,00,000 on maturity",
          "Maximum tenure of 60 months; triggered by non-receipt of dividends from an overseas subsidiary",
          "Maximum tenure of 24 months; triggered by an employee strike delaying AGM accounts"
        ],
        "correctAnswer": "B",
        "correctIndex": 1,
        "difficulty": "Hard",
        "explanation": "In Chapter 12 (Textbook p. 181, Specimen Petition to NCLT by Sunrise Limited), the company clarifies that it had accepted public deposits worth Rs. 60,00,000 for the maximum permissible period of 36 months. Owing to temporary financial difficulties, it petitions the NCLT to extend the repayment period by 12 months in the depositors' and company's interest."
      }
    ]
  }
];
