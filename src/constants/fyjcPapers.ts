import type { ExamPaper } from '../types/exam.ts';

export const FYJC_PAPERS: ExamPaper[] = [
  {
    paperId: 'FYJC_IT_MOCK_TEST',
    title: 'FYJC PRACTICE PAPER',
    subtitle: 'Complete 80-mark Maharashtra State Board interface covering Basics of IT, DBMS, HTML5, CSS, JavaScript & Cyber Law.',
    boardTitle: 'Maharashtra State Board of Secondary & Higher Secondary Education',
    examHeading: 'Online Examination Std-XI (FYJC)',
    subject: 'IT',
    subjectCode: '99',
    collegeIndexNo: '3304004',
    batch: 'B1',
    batchPrefix: 'B1',
    placementSection: 'Mock Tests',
    durationMinutes: 180,
    totalMarks: 80,
    passPercentage: 35,
    invigilatorCode: 'INV2026',
    invigilatorPassword: '1234',
    status: 'published',
    sections: [
      {
        id: 'Q1',
        shortLabel: 'Q1',
        title: 'Question No 1. FILL IN THE BLANKS',
        type: 'fill-blank',
        marksPerQuestion: 1,
        questionCount: 10,
        totalMarks: 10,
        marksFormula: '10 x 1 = 10 Marks',
        questions: [
          {
            id: 'q1_1',
            label: 'Q1',
            prompt: '_______ is the raw facts and figures which by themselves do not carry any meaningful message.',
            correctText: ['data'],
          },
          {
            id: 'q1_2',
            label: 'Q2',
            prompt: 'A group of 8 bits is called a _______ .',
            correctText: ['byte'],
          },
          {
            id: 'q1_3',
            label: 'Q3',
            prompt: '_______ is an open-source operating system kernel originally created by Linus Torvalds.',
            correctText: ['linux'],
          },
          {
            id: 'q1_4',
            label: 'Q4',
            prompt: 'In RDBMS, a row in a table is also known as a _______ .',
            correctText: ['tuple', 'record'],
          },
          {
            id: 'q1_5',
            label: 'Q5',
            prompt: 'The _______ key uniquely identifies each record in a database table.',
            correctText: ['primary', 'primary key'],
          },
          {
            id: 'q1_6',
            label: 'Q6',
            prompt: 'In HTML5, the _______ tag is used to create a hyperlink to another web page.',
            correctText: ['<a>', 'a', 'anchor'],
          },
          {
            id: 'q1_7',
            label: 'Q7',
            prompt: 'CSS stands for _______ Style Sheets.',
            correctText: ['cascading'],
          },
          {
            id: 'q1_8',
            label: 'Q8',
            prompt: 'In JavaScript, the _______ keyword is used to declare a block-scoped variable.',
            correctText: ['let', 'const'],
          },
          {
            id: 'q1_9',
            label: 'Q9',
            prompt: '_______ is a fraudulent practice of sending fake emails pretending to be from reputable institutions to steal sensitive data.',
            correctText: ['phishing'],
          },
          {
            id: 'q1_10',
            label: 'Q10',
            prompt: 'The Indian cyber law legislation enacted in the year 2000 is known as the _______ Act 2000.',
            correctText: ['it', 'information technology'],
          },
        ],
      },
      {
        id: 'Q2',
        shortLabel: 'Q2',
        title: 'Question No 2. TRUE/FALSE',
        type: 'true-false',
        marksPerQuestion: 1,
        questionCount: 10,
        totalMarks: 10,
        marksFormula: '10 x 1 = 10 Marks',
        questions: [
          {
            id: 'q2_1',
            label: 'Q1',
            prompt: 'RAM is a non-volatile primary memory that retains data even when power is turned off.',
            correctBoolean: 'False',
          },
          {
            id: 'q2_2',
            label: 'Q2',
            prompt: 'Open-source software allows users to view, modify, and distribute its source code.',
            correctBoolean: 'True',
          },
          {
            id: 'q2_3',
            label: 'Q3',
            prompt: 'LAN stands for Local Area Network and typically covers a small geographical area like a computer lab or building.',
            correctBoolean: 'True',
          },
          {
            id: 'q2_4',
            label: 'Q4',
            prompt: 'In a relational database, a Primary Key column can contain NULL values.',
            correctBoolean: 'False',
          },
          {
            id: 'q2_5',
            label: 'Q5',
            prompt: 'SQL SELECT statement is used to retrieve data from one or more database tables.',
            correctBoolean: 'True',
          },
          {
            id: 'q2_6',
            label: 'Q6',
            prompt: 'The <br> tag in HTML is an empty (self-closing) tag that does not require a closing tag.',
            correctBoolean: 'True',
          },
          {
            id: 'q2_7',
            label: 'Q7',
            prompt: 'In HTML, <h6> represents the largest heading size while <h1> represents the smallest.',
            correctBoolean: 'False',
          },
          {
            id: 'q2_8',
            label: 'Q8',
            prompt: 'JavaScript is strictly a server-side compiled language and cannot execute inside a web browser.',
            correctBoolean: 'False',
          },
          {
            id: 'q2_9',
            label: 'Q9',
            prompt: 'The onclick event in JavaScript triggers when a user clicks an HTML element.',
            correctBoolean: 'True',
          },
          {
            id: 'q2_10',
            label: 'Q10',
            prompt: 'Using a strong combination of uppercase letters, lowercase letters, numbers, and symbols helps secure online accounts.',
            correctBoolean: 'True',
          },
        ],
      },
      {
        id: 'Q3',
        shortLabel: 'Q3',
        title: 'Question No 3. (MCQ1) SINGLE CORRECT ANS',
        type: 'mcq-single',
        marksPerQuestion: 1,
        questionCount: 10,
        totalMarks: 10,
        marksFormula: '10 x 1 = 10 Marks',
        questions: [
          {
            id: 'q3_1',
            label: 'Q1',
            prompt: 'Which protocol is primarily used to transfer web pages securely over the internet?',
            options: ['FTP', 'SMTP', 'HTTPS', 'POP3'],
            correctOptionIndex: 2,
          },
          {
            id: 'q3_2',
            label: 'Q2',
            prompt: 'Which of the following is an example of an Open Source Relational Database Management System?',
            options: ['MS Access', 'PostgreSQL', 'Oracle Commercial', 'MS Excel'],
            correctOptionIndex: 1,
          },
          {
            id: 'q3_3',
            label: 'Q3',
            prompt: 'In DBMS, a column in a table is formally referred to as an _______.',
            options: ['Tuple', 'Attribute', 'Degree', 'Relation'],
            correctOptionIndex: 1,
          },
          {
            id: 'q3_4',
            label: 'Q4',
            prompt: 'Which HTML tag is used to define an unordered (bulleted) list?',
            options: ['<ol>', '<li>', '<ul>', '<dl>'],
            correctOptionIndex: 2,
          },
          {
            id: 'q3_5',
            label: 'Q5',
            prompt: 'Which HTML5 input type provides a color picker interface for the user?',
            options: ['type="palette"', 'type="color"', 'type="rgb"', 'type="picker"'],
            correctOptionIndex: 1,
          },
          {
            id: 'q3_6',
            label: 'Q6',
            prompt: 'To apply CSS rules inside the <head> section of a single HTML document, which CSS method is used?',
            options: ['Inline CSS', 'External CSS', 'Internal CSS', 'Script CSS'],
            correctOptionIndex: 2,
          },
          {
            id: 'q3_7',
            label: 'Q7',
            prompt: 'Which CSS property is used to change the text color of an HTML element?',
            options: ['font-color', 'text-color', 'color', 'background-color'],
            correctOptionIndex: 2,
          },
          {
            id: 'q3_8',
            label: 'Q8',
            prompt: 'Which JavaScript dialog method displays a message with OK and Cancel buttons?',
            options: ['alert()', 'confirm()', 'prompt()', 'console.log()'],
            correctOptionIndex: 1,
          },
          {
            id: 'q3_9',
            label: 'Q9',
            prompt: 'What is the correct output of typeof 42 in JavaScript?',
            options: ['"integer"', '"number"', '"float"', '"string"'],
            correctOptionIndex: 1,
          },
          {
            id: 'q3_10',
            label: 'Q10',
            prompt: 'Unauthorized copying and distribution of copyrighted software is known as _______.',
            options: ['Software Piracy', 'Plagiarism', 'Spamming', 'Cracking'],
            correctOptionIndex: 0,
          },
        ],
      },
      {
        id: 'Q4',
        shortLabel: 'Q4',
        title: 'Question No 4. (MCQ2) TWO CORRECT ANS',
        type: 'mcq-two',
        marksPerQuestion: 2,
        questionCount: 10,
        totalMarks: 20,
        marksFormula: '10 x 2 = 20 Marks',
        questions: [
          {
            id: 'q4_1',
            label: 'Q1',
            prompt: 'Which of the following are valid HTML5 semantic elements?',
            options: ['<header>', '<blink>', '<article>', '<font>', '<marquee>'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_2',
            label: 'Q2',
            prompt: 'Select two examples of open-source operating systems.',
            options: ['Ubuntu Linux', 'macOS', 'Windows 11', 'Fedora', 'iOS'],
            correctOptionIndices: [0, 3],
          },
          {
            id: 'q4_3',
            label: 'Q3',
            prompt: 'Which two SQL commands belong to Data Manipulation Language (DML)?',
            options: ['CREATE', 'INSERT', 'DROP', 'UPDATE', 'ALTER'],
            correctOptionIndices: [1, 3],
          },
          {
            id: 'q4_4',
            label: 'Q4',
            prompt: 'Following are valid attributes of the HTML <img> tag:',
            options: ['src', 'href', 'alt', 'method', 'action'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_5',
            label: 'Q5',
            prompt: 'Which two are valid HTML5 <input> types for collecting date/time or numeric values?',
            options: ['date', 'paragraph', 'number', 'heading', 'bold'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_6',
            label: 'Q6',
            prompt: 'Which two CSS properties control the font appearance of text?',
            options: ['font-size', 'border-radius', 'font-family', 'margin-top', 'display'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_7',
            label: 'Q7',
            prompt: 'Select two valid looping statements available in JavaScript:',
            options: ['for', 'repeat-until', 'while', 'loop-each', 'iterate'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_8',
            label: 'Q8',
            prompt: 'Which two operators in JavaScript are logical operators?',
            options: ['&&', '+=', '||', '++', '==='],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_9',
            label: 'Q9',
            prompt: 'Identify two common types of Cyber Crimes:',
            options: ['Identity Theft', 'Data Normalization', 'Ransomware Attack', 'Cloud Backup', 'Defragmentation'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'q4_10',
            label: 'Q10',
            prompt: 'Which two practices protect a computer system from malware?',
            options: ['Keeping Antivirus Updated', 'Opening Unknown Email Attachments', 'Enabling a Firewall', 'Sharing Passwords', 'Disabling OS Updates'],
            correctOptionIndices: [0, 2],
          },
        ],
      },
      {
        id: 'Q5',
        shortLabel: 'Q5',
        title: 'Question No 5. (MCQ3) THREE CORRECT ANS',
        type: 'mcq-three',
        marksPerQuestion: 3,
        questionCount: 2,
        totalMarks: 6,
        marksFormula: '2 x 3 = 6 Marks',
        questions: [
          {
            id: 'q5_1',
            label: 'Q1',
            prompt: 'Which three of the following are valid HTML table tags?',
            options: ['<tr>', '<colbox>', '<td>', '<rowset>', '<th>', '<grid>'],
            correctOptionIndices: [0, 2, 4],
          },
          {
            id: 'q5_2',
            label: 'Q2',
            prompt: 'Select three valid data types supported in LibreOffice Base / SQL databases:',
            options: ['VARCHAR', 'INTEGER', 'SOUNDWAVE', 'BOOLEAN', 'HTMLDOC', 'STYLE'],
            correctOptionIndices: [0, 1, 3],
          },
        ],
      },
      {
        id: 'Q6',
        shortLabel: 'Q6',
        title: 'Question No 6. REARRANGE / MATCH THE FOLLOWING',
        type: 'match',
        marksPerQuestion: 1,
        questionCount: 4,
        totalMarks: 4,
        marksFormula: '4 x 1 = 4 Marks',
        questions: [
          {
            id: 'q6_match',
            label: 'Q1',
            prompt: 'Match the Following (Enter the matching number 1, 2, 3, or 4 for each item A–D):',
            matchLeft: [
              { key: 'A', text: '<tr>' },
              { key: 'B', text: 'Foreign Key' },
              { key: 'C', text: 'onmouseover' },
              { key: 'D', text: 'Cyber Bullying' },
            ],
            matchRight: [
              { num: '1', text: 'Links two relational database tables' },
              { num: '2', text: 'Harassment using digital devices or social media' },
              { num: '3', text: 'Defines a row inside an HTML table' },
              { num: '4', text: 'JavaScript event triggered when mouse pointer moves over an element' },
            ],
            correctMatches: {
              A: '3',
              B: '1',
              C: '4',
              D: '2',
            },
          },
        ],
      },
      {
        id: 'Q7',
        shortLabel: 'Q7',
        title: 'Question No 7. SHORT ANSWER',
        type: 'short-answer',
        marksPerQuestion: 2,
        questionCount: 5,
        totalMarks: 10,
        marksFormula: '5 x 2 = 10 Marks',
        questions: [
          {
            id: 'q7_1',
            label: 'Q1',
            prompt: 'Differentiate between Primary Memory (RAM) and Secondary Memory (Hard Disk / SSD) (any 2 points).',
            modelAnswer:
              '1) RAM is volatile temporary memory whereas Secondary Memory is non-volatile permanent storage.\n2) RAM has faster access speed and smaller capacity compared to Secondary Memory.',
          },
          {
            id: 'q7_2',
            label: 'Q2',
            prompt: 'What is a Database Management System (DBMS)? Give two examples.',
            modelAnswer:
              'A DBMS is software used to create, store, manage, and retrieve structured data efficiently. Examples: LibreOffice Base, MySQL, PostgreSQL.',
          },
          {
            id: 'q7_3',
            label: 'Q3',
            prompt: 'Explain the difference between Cellspacing and Cellpadding in an HTML table.',
            modelAnswer:
              'Cellpadding controls the space between cell content and its border, while Cellspacing controls the space between adjacent table cells.',
          },
          {
            id: 'q7_4',
            label: 'Q4',
            prompt: 'What is the purpose of the document.getElementById() method in JavaScript?',
            modelAnswer:
              'document.getElementById("id") accesses and returns the HTML element matching the specified unique id attribute so JavaScript can read or modify its content or style.',
          },
          {
            id: 'q7_5',
            label: 'Q5',
            prompt: 'List any four safety guidelines to stay safe against cyber crimes.',
            modelAnswer:
              '1) Use strong unique passwords and 2FA.\n2) Do not click suspicious links or attachments.\n3) Keep OS and antivirus updated.\n4) Avoid sharing personal OTPs or banking details.',
          },
        ],
      },
      {
        id: 'Q8',
        shortLabel: 'Q8',
        title: 'Question No 8. WRITE A PROGRAM',
        type: 'program',
        marksPerQuestion: 5,
        questionCount: 2,
        totalMarks: 10,
        marksFormula: '2 x 5 = 10 Marks',
        questions: [
          {
            id: 'q8_1',
            label: 'Q1',
            prompt:
              'Write an HTML5 program to create a Student Registration Form containing fields for Student Name (text), Date of Birth (date), Email (email), Stream (Science/Commerce/Arts radio buttons), and a Submit button.',
            modelAnswer: `<!DOCTYPE html>
<html>
<head><title>FYJC Student Form</title></head>
<body>
  <h2>Student Registration</h2>
  <form>
    Name: <input type="text" name="sname" required><br><br>
    DOB: <input type="date" name="dob"><br><br>
    Email: <input type="email" name="email"><br><br>
    Stream:
    <input type="radio" name="stream" value="Science"> Science
    <input type="radio" name="stream" value="Commerce"> Commerce
    <input type="radio" name="stream" value="Arts"> Arts<br><br>
    <input type="submit" value="Submit">
  </form>
</body>
</html>`,
          },
          {
            id: 'q8_2',
            label: 'Q2',
            prompt:
              'Write an HTML5 + JavaScript program that accepts a number from the user and displays whether the number is Even or Odd when a button is clicked.',
            modelAnswer: `<!DOCTYPE html>
<html>
<head>
  <title>Even or Odd Checker</title>
  <script>
    function checkNumber() {
      var n = parseInt(document.getElementById("num").value);
      if (n % 2 === 0) {
        alert(n + " is Even");
      } else {
        alert(n + " is Odd");
      }
    }
  </script>
</head>
<body>
  Enter Number: <input type="number" id="num">
  <button onclick="checkNumber()">Check</button>
</body>
</html>`,
          },
        ],
      },
    ],
  },
  {
    paperId: 'FYJC_IT_WEB_UNIT',
    title: 'FYJC IT Unit Test: HTML5, CSS & JavaScript',
    subtitle: 'Focused 40-mark chapter assessment ideal for classroom lab tests and weekly student portal quizzes.',
    boardTitle: 'Maharashtra State Board of Secondary & Higher Secondary Education',
    examHeading: 'Online Examination Std-XI (FYJC) — Unit Test',
    subjectCode: '97',
    collegeIndexNo: '31116***',
    batch: 'B2',
    durationMinutes: 60,
    totalMarks: 40,
    invigilatorPassword: '1234',
    sections: [
      {
        id: 'Q1',
        shortLabel: 'Q1',
        title: 'Question No 1. FILL IN THE BLANKS',
        type: 'fill-blank',
        marksPerQuestion: 1,
        questionCount: 5,
        totalMarks: 5,
        marksFormula: '5 x 1 = 5 Marks',
        questions: [
          {
            id: 'u1_1',
            label: 'Q1',
            prompt: 'The <!DOCTYPE html> declaration tells the browser that the document is written in _______ .',
            correctText: ['html5', 'html 5', 'html'],
          },
          {
            id: 'u1_2',
            label: 'Q2',
            prompt: 'In HTML, the _______ attribute provides alternative text if an image fails to load.',
            correctText: ['alt'],
          },
          {
            id: 'u1_3',
            label: 'Q3',
            prompt: 'An external CSS file is linked to an HTML document using the _______ tag.',
            correctText: ['<link>', 'link'],
          },
          {
            id: 'u1_4',
            label: 'Q4',
            prompt: 'In JavaScript, single-line comments begin with _______ .',
            correctText: ['//'],
          },
          {
            id: 'u1_5',
            label: 'Q5',
            prompt: 'The _______ method converts a string to an integer in JavaScript.',
            correctText: ['parseint', 'parseint()', 'number'],
          },
        ],
      },
      {
        id: 'Q2',
        shortLabel: 'Q2',
        title: 'Question No 2. TRUE/FALSE',
        type: 'true-false',
        marksPerQuestion: 1,
        questionCount: 5,
        totalMarks: 5,
        marksFormula: '5 x 1 = 5 Marks',
        questions: [
          {
            id: 'u2_1',
            label: 'Q1',
            prompt: 'Inline CSS has higher priority than External CSS for the same element.',
            correctBoolean: 'True',
          },
          {
            id: 'u2_2',
            label: 'Q2',
            prompt: 'The <title> tag displays its text inside the main browser body viewport.',
            correctBoolean: 'False',
          },
          {
            id: 'u2_3',
            label: 'Q3',
            prompt: 'In HTML forms, method="POST" sends form data inside the HTTP request body rather than the URL.',
            correctBoolean: 'True',
          },
          {
            id: 'u2_4',
            label: 'Q4',
            prompt: 'JavaScript variable names can start with a digit such as 1value.',
            correctBoolean: 'False',
          },
          {
            id: 'u2_5',
            label: 'Q5',
            prompt: 'The <video> tag is introduced in HTML5 to embed video content natively without plugins.',
            correctBoolean: 'True',
          },
        ],
      },
      {
        id: 'Q3',
        shortLabel: 'Q3',
        title: 'Question No 3. (MCQ1) SINGLE CORRECT ANS',
        type: 'mcq-single',
        marksPerQuestion: 1,
        questionCount: 5,
        totalMarks: 5,
        marksFormula: '5 x 1 = 5 Marks',
        questions: [
          {
            id: 'u3_1',
            label: 'Q1',
            prompt: 'Which CSS selector targets an HTML element with id="banner"?',
            options: ['.banner', '#banner', '*banner', 'banner'],
            correctOptionIndex: 1,
          },
          {
            id: 'u3_2',
            label: 'Q2',
            prompt: 'Which attribute makes an HTML form input mandatory before submission?',
            options: ['validate', 'mandatory', 'required', 'checked'],
            correctOptionIndex: 2,
          },
          {
            id: 'u3_3',
            label: 'Q3',
            prompt: 'Which JavaScript operator checks both value and data type equality?',
            options: ['==', '=', '===', '!='],
            correctOptionIndex: 2,
          },
          {
            id: 'u3_4',
            label: 'Q4',
            prompt: 'Which tag defines a clickable button in HTML?',
            options: ['<btn>', '<button>', '<click>', '<action>'],
            correctOptionIndex: 1,
          },
          {
            id: 'u3_5',
            label: 'Q5',
            prompt: 'In CSS, background-color: yellow; sets the color of:',
            options: ['Text foreground', 'Element border', 'Element background', 'Shadow'],
            correctOptionIndex: 2,
          },
        ],
      },
      {
        id: 'Q4',
        shortLabel: 'Q4',
        title: 'Question No 4. (MCQ2) TWO CORRECT ANS',
        type: 'mcq-two',
        marksPerQuestion: 2,
        questionCount: 5,
        totalMarks: 10,
        marksFormula: '5 x 2 = 10 Marks',
        questions: [
          {
            id: 'u4_1',
            label: 'Q1',
            prompt: 'Select two valid HTML list tags:',
            options: ['<ol>', '<list>', '<ul>', '<item>', '<bullet>'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'u4_2',
            label: 'Q2',
            prompt: 'Which two are valid JavaScript popup boxes?',
            options: ['alert()', 'dialog()', 'prompt()', 'popup()', 'message()'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'u4_3',
            label: 'Q3',
            prompt: 'Following are valid CSS properties:',
            options: ['font-size', 'text-shade', 'background-color', 'font-name', 'letter-color'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'u4_4',
            label: 'Q4',
            prompt: 'Which two HTML5 tags are used for multimedia embedding?',
            options: ['<audio>', '<sound>', '<video>', '<movie>', '<media>'],
            correctOptionIndices: [0, 2],
          },
          {
            id: 'u4_5',
            label: 'Q5',
            prompt: 'Which two attributes belong to the HTML <form> tag?',
            options: ['action', 'src', 'method', 'href', 'alt'],
            correctOptionIndices: [0, 2],
          },
        ],
      },
      {
        id: 'Q5',
        shortLabel: 'Q5',
        title: 'Question No 5. (MCQ3) THREE CORRECT ANS',
        type: 'mcq-three',
        marksPerQuestion: 3,
        questionCount: 1,
        totalMarks: 3,
        marksFormula: '1 x 3 = 3 Marks',
        questions: [
          {
            id: 'u5_1',
            label: 'Q1',
            prompt: 'Select three valid JavaScript event handlers:',
            options: ['onclick', 'onhover', 'onload', 'onpresskey', 'onchange', 'onwrite'],
            correctOptionIndices: [0, 2, 4],
          },
        ],
      },
      {
        id: 'Q6',
        shortLabel: 'Q6',
        title: 'Question No 6. REARRANGE / MATCH THE FOLLOWING',
        type: 'match',
        marksPerQuestion: 1,
        questionCount: 4,
        totalMarks: 4,
        marksFormula: '4 x 1 = 4 Marks',
        questions: [
          {
            id: 'u6_match',
            label: 'Q1',
            prompt: 'Match the HTML/CSS item on the left with its purpose on the right:',
            matchLeft: [
              { key: 'A', text: '<a href="...">' },
              { key: 'B', text: 'text-decoration: underline' },
              { key: 'C', text: '<select>' },
              { key: 'D', text: 'isNaN()' },
            ],
            matchRight: [
              { num: '1', text: 'Checks whether a value is Not-a-Number in JavaScript' },
              { num: '2', text: 'Creates a drop-down list in an HTML form' },
              { num: '3', text: 'Creates a clickable hyperlink' },
              { num: '4', text: 'Adds an underline to text via CSS' },
            ],
            correctMatches: {
              A: '3',
              B: '4',
              C: '2',
              D: '1',
            },
          },
        ],
      },
      {
        id: 'Q7',
        shortLabel: 'Q7',
        title: 'Question No 7. SHORT ANSWER',
        type: 'short-answer',
        marksPerQuestion: 2,
        questionCount: 1,
        totalMarks: 2,
        marksFormula: '1 x 2 = 2 Marks',
        questions: [
          {
            id: 'u7_1',
            label: 'Q1',
            prompt: 'Explain the three ways CSS can be inserted into an HTML page.',
            modelAnswer:
              '1) Inline CSS using the style attribute on an element.\n2) Internal CSS inside a <style> tag in the <head>.\n3) External CSS in a separate .css file linked via <link>.',
          },
        ],
      },
      {
        id: 'Q8',
        shortLabel: 'Q8',
        title: 'Question No 8. WRITE A PROGRAM',
        type: 'program',
        marksPerQuestion: 6,
        questionCount: 1,
        totalMarks: 6,
        marksFormula: '1 x 6 = 6 Marks',
        questions: [
          {
            id: 'u8_1',
            label: 'Q1',
            prompt:
              'Write an HTML program to display "FYJC Information Technology" in blue color and font size 30px using Internal CSS, with a light yellow page background.',
            modelAnswer: `<!DOCTYPE html>
<html>
<head>
  <title>FYJC IT</title>
  <style>
    body { background-color: lightyellow; }
    h1 { color: blue; font-size: 30px; }
  </style>
</head>
<body>
  <h1>FYJC Information Technology</h1>
</body>
</html>`,
          },
        ],
      },
    ],
  },
];
