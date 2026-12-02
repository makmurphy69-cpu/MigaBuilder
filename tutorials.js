// Shared extras (privacy badge, dark mode, work auto-save) for every tool page.
(function(){if(document.querySelector('script[src*="miga-extras.js"]'))return;const s=document.createElement('script');s.src='miga-extras.js';s.defer=true;document.head.appendChild(s)})();
(function(){
  'use strict';
  const file=(location.pathname.split('/').pop()||'index.html').toLowerCase();
  const tools={
    'website-builder.html':['Website Builder','describe a business and choose the pages and features you need','Draft the site','preview every page, refine the copy, then download or publish it'],
    'app-forge.html':['App Forge','describe the browser app and the result it should produce','Generate app','test the app, refine it, and download the finished HTML'],
    'bot-forge.html':['Bot Forge','add the website details and questions customers usually ask','Build bot','test answers, refine them, and copy the widget to your site'],
    'cartoon-forge.html':['Cartoon Forge','describe the characters, setting, story, dialogue, and ending','Generate cartoon','play the cartoon, refine scenes, then record or download it'],
    'clip-forge.html':['Clip Forge','upload a video and choose the cut, captions, or translation','Process clip','preview the edit and download the finished clip'],
    'code-forge.html':['Code Forge','choose Python or JavaScript and describe what you want to learn','Start lesson','run the examples, answer the exercises, and continue at your pace'],
    'contract-forge.html':['Contract Forge','choose the agreement type and enter the real parties and terms','Draft contract','review every clause carefully, edit it, and export the document'],
    'cv-forge.html':['CV Forge','enter your contact details, summary, experience, education, and strongest skills','Download PDF','check the live preview, proofread every detail, and download or print the CV'],
    'document-forge.html':['Document Forge','drop in a document, image, or PDF and choose the output format','Convert & download','check the preview and open the converted download'],
    'file-forge.html':['File Forge','upload an image and choose the new format or size','Convert file','check the preview and download the converted file'],
    'game-forge.html':['Game Forge','describe the game, controls, goal, art style, and difficulty','Generate game','play-test it, request changes, and download the finished game'],
    '3d-game-forge.html':['3D Game Forge','describe your game in a sentence, or pick a template such as the endless runner, kart racer or maze','Make my 3D game','press Play, then change the world, hero, enemies and sliders, paint your own level, and copy the share link or download the game'],
    'invoice-forge.html':['Invoice Forge','enter the seller, customer, line items, prices, and payment terms','Create invoice','verify the totals and download or print the invoice'],
    'image-studio.html':['Image Studio','choose one or more images and select the background, collage, meme, thumbnail, or upscale tab','Apply background effect','check the live canvas and download the finished PNG'],
    'picture-forge.html':['Picture Forge','describe the picture and choose its style, shape and resolution','Generate picture','download the result or continue editing it in Image Studio'],
    'everyday-forge.html':['Everyday Forge','choose a helper: charts, writing, passwords, units, currencies, or the loan, savings, margin and percentage calculators','Calculate','review the result and copy or download it'],
    'grammar-forge.html':['Grammar Forge','choose a language and paste or type the writing you want to improve','Check writing','review each explanation, accept the useful fixes, and copy the corrected text'],
    'templates.html':['Template Gallery','browse the ready-made starting points and choose the result you want to create','Open template','customise the selected template in its Forge tool'],
    'logo-forge.html':['Logo Forge','enter the brand name, industry, style, colors, and symbol ideas','Generate logo','compare the result and download the logo, favicon, and brand kit'],
    'merge-forge.html':['Merge Forge','add clips, images, text, and music in the order you want','Merge media','preview the timeline and export the combined video'],
    'meet-forge.html':['Meet Forge','enter your name and create a meeting or an always-open community','Create new meeting','invite people, use the video room, or start separate topic discussions'],
    'ocr-forge.html':['OCR Forge','choose a clear image and select the document language','Extract text','check names and numbers, then copy or download the text'],
    'utility-forge.html':['Utility Forge','choose a tool: the JSON viewer, Base64, URL and JWT decoding, lorem ipsum and UUIDs, timestamps, CSV/JSON, text combining or checksums','Format & view','review the result and copy or download it'],
    'cipher-forge.html':['Cipher Forge','pick a secret code such as the shift code and type your message — or choose Decode and paste one','Copy','copy the coded message, save it as a picture or share a link, and send the decoding instructions to your friend'],
    'coloring-forge.html':['Coloring Forge','type your child’s name, pick a page type such as a coloring page, tracing sheet or maze and press the button','➕ Add to book','add every page you like to the book, then download the book as a PDF or print it'],
    'markdown-forge.html':['Markdown Forge','type Markdown on the left or open a file, using the toolbar for headings, lists, links and tables','Download .md','check the live preview, then download it as .md, HTML or PDF, or copy it as formatted text'],
    'site-checkup.html':['Website Checkup','upload or paste the HTML you want to review','Run website checkup','work through the SEO and accessibility fixes, then download the report'],
    'pdf-forge.html':['PDF Forge','choose one or more PDF files and set the page order or rotation','Merge / create PDF','download the finished PDF or split pages into a ZIP'],
    'pdf-edit-forge.html':['Sign Documents','choose a PDF, Word file or photo of a document, then draw, type or upload your signature and press Use this signature','+ Signature','drag it into place, add the date if needed and download the signed document'],
    'pdf-compress.html':['Compress PDF','choose the PDF you want to make smaller and pick a compression level','Compress PDF','compare the sizes and download the compressed copy'],
    'sim-forge.html':['Vehicle Simulator','choose a vehicle, read how it works and learn its controls','Start the simulator','complete each mission, then take the knowledge check'],
    'geo-forge.html':['Geography Forge','click a country on the map or search for it to read its facts, history and customs','Generate quiz','answer the questions and review the ones you missed'],
    'project-hub.html':['Project Hub','review the projects and settings stored in this browser','Export local backup','open a project, restore a backup, or remove local data you no longer need'],
    'repurpose-forge.html':['Repurpose Forge','paste one piece of content and describe its audience and call to action','Create publishing pack','review, personalise, and copy the formats you need'],
    'form-forge.html':['Form Forge','add a title and list each question with its response type','Download form HTML','preview the form and share the self-contained downloaded file'],
    'cad-forge.html':['CAD Forge','set the wall height, wall thickness and roof, then draw walls, doors and windows on the plan','Load sample house','check the 3D house and timber frame, then download the drawings, material list and DXF file'],
    'boat-forge.html':['Boat Forge','pick a starting boat such as a skiff, canoe or sailboat, then shape the hull with the size and shape sliders','Add-ons','add people, an engine, a mast or a cabin, watch it float in 3D, then check the lines plan, stability and plywood panels and download the files'],
    'model-forge.html':['Model Forge','describe the 3D object and set its measurements and shape','Generate model','inspect it from every angle and export the printable model'],
    'music-forge.html':['Music Forge','describe the music (style, mood, speed, length) or tap a quick idea','Make my music','change it with one tap, then trim, fade and download MP3 or WAV in Finish & use, or send it to another tool'],
    'name-forge.html':['Name Forge','describe the business, audience, tone, and useful keywords','Generate names','shortlist the strongest names and check their domains'],
    'paint-forge.html':['Paint Forge','open an image or blank canvas and choose the editing tools','Apply edit','work with layers, compare the result, and export the image'],
    'palette-forge.html':['Palette Forge','choose a starting color and a harmony, or take the colors from a photo','Generate palette','check contrast, copy the colors, and turn them into a CSS gradient or a box shadow'],
    'post-forge.html':['Post Forge','choose the platform and describe the message, audience, and goal','Create post','refine the wording and image, then copy or publish the post'],
    'qr-forge.html':['QR Forge','paste the destination link or text and choose the QR style','Create QR code','scan-test it and download the final code'],
    'record-forge.html':['Record Forge','choose the screen or tab, microphone, and recording quality','Start recording','demonstrate the task, stop the recording, and download the WebM file'],
    'screen-forge.html':['Screen Share Forge','create a support session and choose what you want to share','Start session','share the link safely and end the session when help is finished'],
    'slide-forge.html':['Slide Forge','describe the topic, audience, purpose, and number of slides','Generate presentation','review each slide and download the PowerPoint file'],
    'talk-forge.html':['Talk Forge','upload a photo and add or record the spoken audio','Create talking photo','preview the lip movement and export the finished video'],
    'video-forge.html':['Video Forge','upload drawings or images and describe how they should move','Create video','preview the motion, adjust it, and download the video'],
    'bug-scanner.html':['Bug Scanner','paste your code, open files or drop a project zip, and choose the language','Scan code','read each problem and how to fix it, check the live preview of what the code builds, then copy the fixed code'],
    'alphabet-forge.html':['Alphabet Forge','choose a writing system such as Thai, Arabic or Mandarin and tap any symbol to hear it','Practise writing it','trace or copy the symbol on the writing pad, press Check for a score, then take the listening quiz'],
    'idea-atlas.html':['Idea Atlas','search or click a philosophy or ideology on the connections map to read its history and key thinkers','Generate quiz','answer the questions against the clock, read each explanation and try to beat your best score'],
    'psychology-atlas.html':['Psychology Atlas','search or click a school, theory or therapy on the connections map to read its history and key psychologists','Generate quiz','answer the questions against the clock, read each explanation and try to beat your best score'],
    'weapons-atlas.html':['Weapons Atlas", "search a weapon, or pick a group such as Siege engines or Firearms, and open any card", "Generate quiz", "read how it worked and how it was used, walk through history with Older and Newer, then beat your best quiz score'],
    'surgery-atlas.html':['Surgery Atlas", "search an operation or a body part, or pick a group such as Heart & blood vessels, and open a card", "Generate quiz", "read why it is done, the steps, recovery and risks, then play the quiz or download a printable one'],
    'medicine-atlas.html':['Medicine & Disease Atlas", "search a disease, vaccine or medicine, or pick a group such as Plagues & pandemics, and open a card", "Generate quiz", "follow the timeline from ancient remedies to mRNA vaccines, then play the quiz'],
    'castle-atlas.html':['Castle Atlas", "search a castle or a castle part, or pick a group such as Parts of a castle, and open a card", "Generate quiz", "read how it defended and its famous siege, then play the quiz'],
    'invention-atlas.html':['Invention Atlas", "search an invention or an inventor, or pick a group such as Transport, and open a card", "Generate quiz", "read who invented it, how it works and what it changed, then play the quiz'],
    'space-atlas.html':['Space Atlas", "search a mission, a planet or an astronomer, or pick a group such as The Moon, and open a card", "Generate quiz", "follow the timeline from Stonehenge to the Webb telescope, then play the quiz'],
    'species-atlas.html':['Species Atlas','search any animal, plant or fungus, or click a group to go down the tree of life','Start quiz','read its photos, classification, status, map and season, add it to your list, then guess species from real photos'],
    'biology-map.html':['Biology Map','tap any living thing on the tree of life to see how long ago we shared an ancestor and how much DNA we share','Generate quiz','explore DNA, gene expression, mutations, evolution and human diversity in the tabs, then play a quiz'],
    'chemistry-map.html':['Chemistry Map','tap any element in the periodic table to see its atom, forms, uses and compounds','Generate quiz','mix elements in the bowl, explore materials and the formula calculator, then play a quiz'],
    'mind-map.html':['Mind Map','start from a mind map, a flowchart or an empty whiteboard, or paste a list of notes','Download PNG','select an idea and press Tab or Enter to add more, draw with the pen, then download a PNG, an SVG or an outline'],
    'physics-map.html':['Physics Map','pick a view — the Solar System, the history of the universe, black holes or the theory map — and tap anything to open its facts','Generate quiz','try the calculators for your weight on Mars, light travel time, E = mc² and time dilation, then play a quiz'],
    'body-map.html':['Body Map','pick a layer (organs, skeleton, muscles and tendons, or skin) and click any part to read how it works, its connections, illnesses and care','Generate quiz','follow a meal in Eating and drinking, try the Fasting slider, then play or make your own quiz'],
    'random-forge.html':['Random Forge','pick what to make and a topic, or leave it on Surprise me','Create something random','lock the parts you like and reroll the rest, then press Build it to open the idea in the matching tool'],
    'voice-forge.html':['Voice Forge','paste your script, or press Try an example script','Make the voice-over','pick a language and voice, listen, then download the voice-over as MP3 or WAV'],
    'audio-forge.html':['Audio Forge','open an audio or video file, or record from your microphone','Keep selection','drag across the waveform to select a part, apply fades, volume or speed, then download MP3 or WAV'],
    'text-compare.html':['Text Compare','paste the original text on the left and the changed version on the right','Compare','review the highlighted additions, removals and changes, then download the report'],
    'exam-checker.html':['Exam Checker','build the exam, choose the question types and tap the correct answers — or press Load demo exam to try it','Load demo exam','print one sheet per student from the class list, test the reader with a photo of the correct answers, drop in every student\'s photo in any order, press Next answer to check, then download the results'],
    'flashcard-forge.html':['Flashcard Forge','create a deck and add cards by typing, pasting a list or letting AI write them from your notes','Make cards','study the due cards, grade how well you remembered each one, then take a test'],
    'jam-forge.html':['Jam Forge','record a clip with the camera, or join videos you already have with Choose videos to join','Record','choose At the same time, One after another or Taking turns, line the clips up with Sync by clap, pick a layout and press Make the video'],
    'vector-forge.html':['Vector Forge','open a PNG or JPG logo, icon or drawing, or press Try an example logo','Download SVG','pick a preset, adjust colors and detail, remove the background if you like, then download the SVG'],
    'regex-forge.html':['Regex Forge','type a regular expression or pick a common pattern, and paste some test text','Write the regex for me','check the highlighted matches and the plain-English explanation, then copy the code for your language'],
    'redact-forge.html':['Redact Forge','paste a log, error message or config file, or press Try an example log','Copy','check the highlighted replacements, copy the safe text, and paste the answer you get back into Put the real values back'],
    'policy-forge.html':['Policy Forge','fill in who runs the site and paste your page code, or press Try an example site','Find services','read What you need, then copy or download the privacy policy, cookie policy, cookie banner, terms and disclosures'],
    'go-forge.html':['Go Forge','work through the lessons, then choose a board size, a level and press','▶ New game','press 💡 Advice before a move or 🔍 Feedback after one, and review your biggest mistakes when the game ends'],
    'letter-forge.html':['Letter Forge','take a photo of the letter, open a PDF or paste the text, or press Try an example letter, and check what will be hidden','Explain this letter','read how urgent it is, tick off the steps, add the deadlines to your calendar, and ask a question or write a reply'],
    'afford-forge.html':['Afford Forge','fill in your take-home pay, costs and savings, or press Try an example, and pick what you are thinking about','Save to compare','read the answer, tick the what-if boxes to test bad luck, and compare a cheaper or later option'],
    'visit-forge.html':['Visit Forge','write the one thing you most want help with, then add your symptoms, medicines and questions, or press Try an example','Download PDF','star your top three questions, read the opening out first, and fill in After the visit on your way out'],
    'cube-forge.html':['Cube Forge','pick a cube size or a cuboid and turn it by dragging the stickers or with the move buttons, then scramble it','Solve my cube','follow the solution move by move, or open Learn and press Show me on each step of the beginner method'],
    'chess-forge.html':['Chess Forge','work through the lessons and puzzles, then choose your colour and a level and press','▶ New game','press 💡 Advice before a move or 🔍 Feedback after one, and review your biggest mistakes when the game ends'],
    'circuit-forge.html':['Circuit Forge','pick a part such as a battery or a bulb and tap two dots to place it, then join the parts with wires','Check my circuit','tap a part to read its voltage and current, and solve the challenges one by one'],
    'graph-forge.html':['Graph Forge','type a formula after y =, such as 2x + 1 or a*sin(b*x), and drag the sliders','Learn & match','tap a curve or a key point to read its coordinates, and try the match-the-graph lessons'],
    'speak-forge.html':['Speak Forge','pick a language and a set, press 🔊 Listen, then','Say it','read your score, practise the red words, and try Train your ear or Your own text'],
    'sign-forge.html':['Sign Forge','open a letter to see the hand shape, then go to Practise with camera and press','Start the camera','make the hand shape and follow the finger-by-finger checklist, then try the quiz or spell a word'],
    'sing-forge.html':['Sing Forge','press 🎤 Start the microphone and sing a note, then open Vocal range and press','Start the test','match notes, sing intervals and follow the melodies — keep your line on the target'],
    'plane-forge.html':['Plane Forge','pick a starting plane such as the trainer, glider or business jet, then change the wing, tail, engine and load','Take-off test','read the stall speed, take-off, climb, ceiling, range and stability checks, look at the charts and pin designs to compare them'],
    'motor-forge.html':['Motor Forge','pick Car or Motorcycle and a starting vehicle, then change the engine: cylinders, bore, stroke, compression and turbo','Engine','check the power curve, change the weight, tyres and gearbox, run the 0–100 test and pin designs to compare them'],
    'puzzle-forge.html':['Puzzle Forge','pick Word scramble, Sudoku or Crossword and the puzzle language, or type your own words in Your words','New crossword','tap the letters or squares to answer, use a hint when you are stuck, and print a puzzle to solve on paper'],
    'dictionary-forge.html':['Dictionary Forge','type a word, choose the language it is in and the language to explain it in','Look it up','read the simple explanation and examples, tap a translation to look it up, and save words to make a crossword'],
    'typing-test.html':['Typing Forge','pick a test — typing, 10-key, data entry, transcription, clerical checking or proofreading — and its length','New test','start typing; when the time is up, see your speed and accuracy, compare them with what jobs ask for and download a certificate'],
    'passport-photo.html':['Passport Photo Forge','choose your country and document, then add a photo or use the camera','📷 Choose a photo','check the guides and the list of checks, make the background plain if needed, and download the printable 4×6 sheet'],
    'grow-forge.html':['Grow Forge','search for a plant such as tomato, or pick one from the list and choose your climate','＋ Add to my garden','read the steps, compare growing with and without equipment, check care and problems, and download your grow plan'],
    'theory-forge.html':['Theory Forge','pick your instrument at the top and start with lesson 1, pressing the play buttons to hear each idea','Songs','open a song, press Practice so it waits for each note, and use Scales & chords to see any scale, chord or progression on your instrument'],
    'tune-forge.html':['Tune Forge','press Start microphone, pick your instrument and tuning, and play one string','Start microphone','tune each string until the needle is green, then use the metronome, the sound level meter and the drone'],
    'noise-forge.html':['Noise Forge','pick a ready-made mix such as Deep sleep, or switch sounds on one by one','▶ Play','set each sound’s volume, add a sleep timer, and save, share or download your mix'],
    'focus-forge.html':['Focus Forge','add what you want to work on to the task list and pick a session length such as 25 / 5','Start','work until the chime, take the short break, and see your focus minutes add up in Your focus'],
    'memory-forge.html':['Memory Forge','choose a game such as Number cards, the Chimp test or the Word list, pick a level or set your own card counts and times, and choose with or without a clock','Start','memorise the cards, put them back in order, check your stars and move on to the next level'],
    '3d-cartoon.html':['3D Cartoon','describe your story in the Story idea box','Make my 3D cartoon','press play to watch it, tick Voices to hear it, or download it as a video'],
    'background-forge.html':['Background Forge','choose a photo with a clear subject','Remove background','check the cut-out edges and download the transparent PNG'],
    'big-five.html':['Big Five Personality','read how the private 50-question test works','Start private test','answer honestly, then read your report across the five dimensions'],
    'design-forge.html':['Design Forge','choose a thumbnail, meme or collage and add your images and text','Create design','check the preview and download the PNG'],
    'media-convert.html':['Media Convert','choose a video or audio file and pick GIF, audio extraction, live transcription, or compress, trim and convert','Create and download GIF','check the result, then download it or copy the transcript'],
    'pattern-lab.html':['Work Pattern Test','read the instructions and start when you are ready','Start work-pattern practice','answer each pattern question, then read the worked explanations and print your report'],
    'reasoning-test.html':['Reasoning Test','read how the private reasoning test works','Start private test','answer the questions, then study the worked explanations and print your report'],
    'strength-compass.html':['Strength Compass','read how the private assessment works','Begin private assessment','choose between each pair of statements, then read your top five strengths'],
    'writing-forge.html':['Writing Forge','paste the text you want to summarize or clean up','Summarize','compare the result, then copy it or download it as a text file']
  };
  const tool=tools[file]; if(!tool)return;
  const languages={
    en:{label:'English',voice:'en-US',watch:'Real walkthrough',hint:'Follow the real controls on this page with captions and voice.',play:'Start walkthrough',pause:'Pause',restart:'Run again',mute:'Voice on',unmute:'Voice off',step:'Step',steps:[n=>`Welcome to ${n}. This walkthrough uses the real tool controls on this page.`,(_,a)=>`First, ${a}. The relevant input is highlighted on the page.`,(_,a,b)=>`Next, choose your settings and use “${b}”. The real action control is highlighted.`,(_,a,b,c)=>`Finally, ${c}. Check the result carefully before publishing or sharing it.`]},
    es:{label:'Español',voice:'es-ES',watch:'Demostración real',hint:'Sigue los controles reales de esta página con subtítulos y voz.',play:'Iniciar demostración',pause:'Pausa',restart:'Repetir',mute:'Voz activada',unmute:'Voz desactivada',step:'Paso',steps:[n=>`Bienvenido a ${n}. Esta demostración utiliza los controles reales de la página.`,()=>`Primero, introduce claramente el contenido solicitado en el campo resaltado.`,(_,a,b)=>`Después, elige la configuración y usa «${b}». El control real está resaltado.`,()=>`Por último, revisa el resultado, haz los cambios necesarios y descárgalo o compártelo.`]},
    ar:{label:'العربية',voice:'ar-SA',watch:'عرض عملي حقيقي',hint:'اتبع عناصر التحكم الحقيقية في هذه الصفحة مع الترجمة والصوت.',play:'بدء العرض',pause:'إيقاف مؤقت',restart:'تشغيل مرة أخرى',mute:'الصوت يعمل',unmute:'الصوت متوقف',step:'الخطوة',steps:[n=>`مرحباً بك في ${n}. يستخدم هذا العرض عناصر التحكم الحقيقية في الصفحة.`,()=>`أولاً، أدخل التفاصيل المطلوبة بوضوح في الحقل المميز.`,(_,a,b)=>`بعد ذلك اختر الإعدادات واستخدم زر ${b}. تم تمييز عنصر التحكم الحقيقي.`,(_,a,b,c)=>`أخيراً، ${c}. تحقق دائماً من النتيجة قبل النشر.`]},
    zh:{label:'中文',voice:'zh-CN',watch:'真实操作演示',hint:'通过字幕和语音跟随本页的真实控件。',play:'开始演示',pause:'暂停',restart:'再次演示',mute:'语音开启',unmute:'语音关闭',step:'步骤',steps:[n=>`欢迎使用${n}。本演示使用页面上的真实工具控件。`,()=>`首先，在突出显示的输入区域清楚填写所需内容。`,(_,a,b)=>`然后选择设置并使用“${b}”。真实操作按钮已突出显示。`,(_,a,b,c)=>`最后，${c}。发布或分享前请仔细检查结果。`]},
    sw:{label:'Kiswahili',voice:'sw-KE',watch:'Mwongozo halisi',hint:'Fuata vidhibiti halisi vya ukurasa huu kwa manukuu na sauti.',play:'Anza mwongozo',pause:'Sitisha',restart:'Rudia',mute:'Sauti imewashwa',unmute:'Sauti imezimwa',step:'Hatua',steps:[n=>`Karibu kwenye ${n}. Mwongozo huu unatumia vidhibiti halisi vya zana kwenye ukurasa huu.`,()=>`Kwanza, weka maelezo kwa uwazi kwenye sehemu iliyoangaziwa.`,(_,a,b)=>`Kisha chagua mipangilio na utumie ${b}. Kidhibiti halisi kimeangaziwa.`,(_,a,b,c)=>`Mwisho, ${c}. Kagua matokeo kabla ya kuyachapisha au kuyashiriki.`]}
  };
  const box=document.createElement('details');box.className='miga-tutorial real-walkthrough';box.open=false;box.innerHTML='<summary><span><b>REAL WALKTHROUGH</b><span id="mt-title"></span></span><span>▶ actual controls</span></summary><div class="miga-tutorial-body"><div class="miga-tutorial-copy"><p id="mt-hint"></p><div class="miga-tutorial-controls"><select id="mt-lang" aria-label="Walkthrough language"></select><button type="button" data-primary id="mt-play"></button><button type="button" id="mt-voice"></button></div><small>Nothing is uploaded. The walkthrough only points to controls already on this page.</small></div><div class="miga-tutorial-screen" aria-live="polite"><span class="miga-tutorial-badge" id="mt-badge"></span><h3 id="mt-heading"></h3><p id="mt-caption"></p><div class="miga-tutorial-progress"><span id="mt-progress"></span></div><div class="miga-tutorial-dots" id="mt-dots"></div></div></div>';
  // The tool comes first: guides sit below it, with a one-line link to them under the header.
  const anchor=document.querySelector('header')||document.body.firstElementChild;
  const jump=document.createElement('a');jump.className='miga-guide-jump';jump.href='#miga-guide';jump.textContent='New here? See how '+tool[0]+' works ↓';
  anchor.insertAdjacentElement('afterend',jump);
  const guides=document.createElement('section');guides.id='miga-guide';guides.className='miga-guides';guides.setAttribute('aria-label','How to use '+tool[0]);
  document.querySelectorAll('.real-demo').forEach(d=>guides.appendChild(d));guides.appendChild(box);
  const foot=document.querySelector('body > footer'),main=document.querySelector('body > main');
  if(foot)foot.before(guides);else if(main)main.after(guides);else document.body.appendChild(guides);
  jump.onclick=e=>{e.preventDefault();box.open=true;guides.scrollIntoView({behavior:'smooth',block:'start'})};
  const q=id=>box.querySelector('#'+id),langSel=q('mt-lang');Object.entries(languages).forEach(([k,v])=>{const o=document.createElement('option');o.value=k;o.textContent=v.label;langSel.appendChild(o)});
  let index=0,timer=null,playing=false,voice=true,activeTarget=null;
  const visible=el=>el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
  const firstVisible=selector=>Array.from(document.querySelectorAll(selector)).find(el=>visible(el)&&!box.contains(el));
  const actionButton=()=>Array.from(document.querySelectorAll('button,input[type="button"],input[type="submit"],a.primary,.primary,a.card')).find(el=>visible(el)&&!box.contains(el)&&new RegExp(tool[2].split(/\s+/).filter(w=>w.length>2).slice(0,2).join('|'),'i').test(el.textContent||el.value||''))||firstVisible('button[data-primary],button.primary,.primary,button[type="submit"],input[type="submit"],a.card');
  const targets=()=>[
    document.querySelector('header')||document.querySelector('h1'),
    firstVisible('main textarea,main input:not([type="hidden"]):not([type="button"]):not([type="submit"]),main select,.panel textarea,.panel input:not([type="hidden"]),.panel select'),
    actionButton(),
    firstVisible('[id*="preview" i],[class*="preview" i],[id*="result" i],[class*="result" i],canvas,video,iframe,[id*="output" i],[class*="output" i]')
  ];
  function focusTarget(){if(activeTarget)activeTarget.classList.remove('miga-live-target');activeTarget=targets()[index]||null;if(activeTarget){activeTarget.classList.add('miga-live-target');activeTarget.scrollIntoView({behavior:'smooth',block:'center'});}}
  const texts=()=>languages[langSel.value].steps.map(fn=>fn(...tool));
  function speak(text){if(!voice||!('speechSynthesis'in window))return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=languages[langSel.value].voice;u.rate=.95;speechSynthesis.speak(u)}
  function render(announce){const l=languages[langSel.value],all=texts();box.dir=langSel.value==='ar'?'rtl':'ltr';q('mt-title').textContent=l.watch;q('mt-hint').textContent=l.hint;q('mt-play').textContent=playing?l.pause:(index?l.restart:l.play);q('mt-voice').textContent=voice?l.mute:l.unmute;q('mt-badge').textContent=l.step+' '+(index+1)+' / '+all.length;q('mt-heading').textContent=index===0?tool[0]:l.watch;q('mt-caption').textContent=all[index];q('mt-progress').style.width=((index+1)/all.length*100)+'%';q('mt-dots').innerHTML=all.map((_,i)=>'<span class="'+(i===index?'active':'')+'"></span>').join('');if(announce){focusTarget();speak(all[index])}}
  function stop(){playing=false;clearTimeout(timer);timer=null;if(activeTarget){activeTarget.classList.remove('miga-live-target');activeTarget=null}if('speechSynthesis'in window)speechSynthesis.cancel();render(false)}
  function advance(){if(!playing)return;render(true);timer=setTimeout(()=>{if(index<texts().length-1){index++;advance()}else stop()},8000)}
  q('mt-play').onclick=()=>{box.open=true;if(playing){stop();return}if(index>=texts().length-1)index=0;playing=true;advance();render(false)};
  q('mt-voice').onclick=()=>{voice=!voice;if(!voice&&'speechSynthesis'in window)speechSynthesis.cancel();render(false)};
  langSel.onchange=()=>{index=0;stop();render(false)};
  box.addEventListener('toggle',()=>{if(!box.open)stop()});render(false);

  if(file==='meet-forge.html'){const actions=document.querySelector('.meeting-actions');if(actions){const cal=document.createElement('button');cal.type='button';cal.className='secondary';cal.textContent='Add to calendar';cal.onclick=()=>{const now=new Date(),end=new Date(now.getTime()+3600000),stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),title=(document.getElementById('roomHeading')?.textContent||'MigaBuilder meeting').replace(/[\n,;]/g,' '),ics=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(now),'DTEND:'+stamp(end),'SUMMARY:'+title,'URL:'+location.href,'DESCRIPTION:'+location.href.replace(/,/g,'\\,'),'END:VEVENT','END:VCALENDAR'].join('\r\n'),a=document.createElement('a'),u=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));a.href=u;a.download='migabuilder-meeting.ics';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};actions.insertBefore(cal,document.getElementById('shareBtn'))}}

  // Narrated video guide + the sample made in it (both produced by scripts/tutorial-videos).
  fetch('videos/manifest.json').then(r=>r.ok?r.json():null).then(m=>{
    const v=m&&m[file];if(!v||!v.video)return;
    const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const mins=Math.floor((v.duration||0)/60)+':'+String((v.duration||0)%60).padStart(2,'0');
    const sampleHref='sample-viewer.html?tool='+encodeURIComponent(file);
    const sum=box.querySelector('summary');
    // No links inside <summary> (a control inside a control confuses screen readers); the sample link is in the opened guide.
    sum.innerHTML='<span><b>VIDEO GUIDE · '+mins+'</b><span>Watch how '+esc(tool[0])+' works — with voice</span><span id="mt-title" hidden></span></span><span class="miga-sum-actions">'+(v.sample?'<span class="miga-sample-link">Includes the sample made in this video</span>':'')+'<span>▶ Watch</span></span>';
    const sec=document.createElement('div');sec.className='miga-video';
    sec.innerHTML='<video controls preload="none" playsinline poster="'+esc(v.poster)+'"><source src="'+esc(v.video)+'" type="video/mp4">Your browser cannot play this video.</video>'+
      '<div class="miga-video-actions">'+(v.sample?'<a class="miga-sample-btn" href="'+sampleHref+'">👀 See the sample made in this video</a>':'')+'<a class="miga-video-dl" href="'+esc(v.video)+'" download>⬇ Download video</a></div>'+
      (v.transcript&&v.transcript.length?'<details class="miga-transcript"><summary>Read the transcript</summary><p>'+v.transcript.map(esc).join('</p><p>')+'</p></details>':'')+
      '<p class="miga-video-note">Prefer to follow along on this page? The interactive walkthrough below points to the real controls.</p>';
    const body=box.querySelector('.miga-tutorial-body');body.parentNode.insertBefore(sec,body);
    box.classList.add('has-video');jump.textContent='▶ New here? Watch the '+mins+' video guide ↓';
    const video=sec.querySelector('video');
    video.addEventListener('play',()=>{if(playing)stop()});
    box.addEventListener('toggle',()=>{if(!box.open)video.pause()});
  }).catch(()=>{});
})();
