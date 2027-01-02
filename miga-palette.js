/* MigaBuilder command palette — press Ctrl+K (⌘K on Mac) on any page to jump to a tool.
 * Also offers quick actions (dark mode, on-screen keyboard, install as an app) and remembers
 * the tools you open most recently. Everything stays in this browser.
 */
(function () {
  'use strict';
  if (window.__migaPalette) return; window.__migaPalette = true;
  // [page, icon, name, what it does, extra search words]
  const TOOLS = [
    ["website-builder.html", "🌐", "Website Builder", "Generate a complete multi-page business site.", "website price list price page menu photos business site html photograph menu ocr book button booking offer salon restaurant table qr code menu order food from table kitchen display screen orders sold out pickup buzzer order ready board number display daily sales dishes sold report"],
    ["game-forge.html", "🥷", "Game Forge", "Turn a prompt into a playable browser game.", ""],
    ["3d-game-forge.html", "🕹️", "3D Game Forge", "Describe a 3D game and play it: runner, racer, maze, platformer, arena or open world — edit the level and share it.", "3d game maker 3d game generator ai game three.js endless runner racing kart racer maze first person platformer arena shooter open world level editor share game no code"],
    ["cartoon-forge.html", "🎞️", "Cartoon Forge", "Create an animated story and record it as video.", ""],
    ["3d-cartoon.html", "🧸", "3D Cartoon", "Describe a story and watch it play as a 3D cartoon with talking characters.", "3d cartoon animation cel shaded toon movie three.js story characters ai video"],
    ["app-forge.html", "📱", "App Forge", "Build a self-contained browser app.", ""],
    ["bot-forge.html", "🤖", "Bot Forge", "Make a website FAQ and chat widget.", ""],
    ["bug-scanner.html", "🐞", "Bug Scanner", "Find, explain and fix bugs in any code — and preview what it builds.", "bug scanner code checker debug debugger error fix code review syntax python javascript html java c++ security lint"],
    ["video-forge.html", "🎬", "Video Forge", "Turn drawings and images into motion.", ""],
    ["talk-forge.html", "🗣️", "Talk Forge", "Make a photo talk: type what it says and it speaks.", ""],
    ["clip-forge.html", "✂️", "Clip Forge", "Trim, caption and translate video, or auto-edit several clips into one.", "auto edit"],
    ["merge-forge.html", "🧩", "Merge Forge", "Combine clips, images, text and music.", ""],
    ["music-forge.html", "🎵", "Music Forge", "Describe music and get a free track, songs with singing, beats.", "song vocals lyrics ai music lyria beat instrumental background soundtrack sound effects loop jingle"],
    ["record-forge.html", "⏺️", "Record Forge", "Record your screen with narration.", ""],
    ["media-convert.html", "🔄", "Media Convert", "Compress, trim and convert video, make GIFs and MP3s, extract audio and transcribe speech.", "ffmpeg video compress trim cut rotate gif mp3 resize remove video metadata gps location exif strip camera data privacy transcribe speech many files batch convert several videos mp3 join clips fade transition background music title slideshow photos ken burns zoom drag order trim each clip caption text on video keep cover id3 tags transcribe many recordings same volume normalize loudness remove wind noise hum hiss from video or sound cut out long pauses silence podcast"],
    ["voice-forge.html", "🎙️", "Voice Forge", "Turn a script into a natural voice-over in 35+ languages and download it as MP3.", "text to speech tts voice generator voice over voiceover narration read aloud ai voice mp3 wav speech synthesis piper swedish spanish arabic chinese swahili offline free"],
    ["audio-forge.html", "🎚️", "Audio Forge", "Trim, join, fade, speed up and convert audio to MP3 or WAV.", "audio editor trim cut join merge mp3 wav fade volume speed reverse voice recorder cutter"],
    ["logo-forge.html", "🎨", "Logo Forge", "Create a logo, favicon and brand kit.", ""],
    ["slide-forge.html", "📊", "Slide Forge", "Generate a downloadable PowerPoint.", ""],
    ["invoice-forge.html", "🧾", "Invoice Forge", "Make quotes and printable invoices.", "invoice quote receipt repeat monthly invoice recurring unpaid reminder overdue paid yearly total bookkeeping income chart costs expenses receipts read receipt photo scan year zip for accountant profit all invoices at once many receipts batch vat per quarter sales tax return mileage log driving journal frequent trips two cars company car log monthly mileage report to sign employee signature finger customer signs quote on phone"],
    ["contract-forge.html", "📜", "Contract Forge", "Draft straightforward agreements.", ""],
    ["cv-forge.html", "📄", "CV Forge", "Create a professional CV and download it as PDF.", ""],
    ["name-forge.html", "✨", "Name Forge", "Find business names and domains.", ""],
    ["post-forge.html", "📣", "Post Forge", "Prepare and publish social posts.", ""],
    ["repurpose-forge.html", "♻️", "Repurpose Forge", "Turn one idea into a complete publishing pack.", ""],
    ["form-forge.html", "📝", "Form Forge", "Create private downloadable forms and surveys.", ""],
    ["document-forge.html", "📄", "Document Forge", "Convert documents, images and PDFs privately.", "pdf to word pdf to docx word to pdf docx to pdf pdf to jpg batch many files at once join pdf whole folder rename file name on page"],
    ["pdf-forge.html", "📕", "PDF Forge", "Merge, split, number, watermark and create PDFs.", "remove pdf metadata author hidden data clean pdf privacy"],
    ["pdf-edit-forge.html", "✍️", "Sign Documents", "Sign PDFs, Word files and photos — draw, type or upload your signature.", ""],
    ["pdf-compress.html", "🗜️", "Compress PDF", "Shrink PDFs for email and upload limits.", ""],
    ["ocr-forge.html", "🔎", "OCR Forge", "Extract editable text from images privately.", ""],
    ["grammar-forge.html", "✓", "Grammar Forge", "Check writing privately in nine languages with actionable suggestions.", ""],
    ["text-compare.html", "⚖️", "Text Compare", "See exactly what changed between two versions of a text.", "text compare diff checker difference compare documents versions changes contract json diff compare json code"],
    ["geo-forge.html", "🗺️", "Geography Forge", "Explore every country on a world map, then generate a quiz.", ""],
    ["sim-forge.html", "🚦", "Vehicle Simulator", "Learn to drive, ride and steer, and fly a 3D plane or helicopter with a real instrument panel.", ""],
    ["reasoning-test.html", "🧠", "Reasoning Test", "Number, logic and shape puzzles with worked explanations.", ""],
    ["pattern-lab.html", "🔷", "Work Pattern Test", "Practise employer-style patterns and learn from worked explanations.", ""],
    ["strength-compass.html", "🧭", "Strength Compass", "Discover your top five personal strengths privately.", ""],
    ["big-five.html", "🧩", "Big Five Personality", "Explore five personality dimensions with a private 50-question report.", ""],
    ["code-forge.html", "🧑‍💻", "Code Forge", "Learn Python and JavaScript.", ""],
    ["alphabet-forge.html", "🔤", "Alphabet Forge", "Hear, learn, write and type the world’s alphabets — with an on-screen keyboard.", "alphabet letters writing script language learn thai arabic chinese mandarin japanese hiragana katakana korean hangul greek russian cyrillic hebrew hindi devanagari georgian pronunciation keyboard typing on-screen keyboard"],
    ["idea-atlas.html", "🏛️", "Idea Atlas", "Explore philosophies and ideologies, their thinkers and connections, then play the quiz.", "philosophy politics ideology history thinkers quiz game liberalism socialism conservatism stoicism marxism feminism"],
    ["psychology-atlas.html", "🧠", "Psychology Atlas", "Explore the history of psychology — its schools, theories, therapies and psychologists — then play the quiz.", "psychology history of psychology psychologists freud jung skinner pavlov piaget behaviourism behaviorism psychoanalysis cognitive cbt therapy theories quiz game"],
    ["weapons-atlas.html", "⚔️", "Weapons Atlas", "The history of weapons, from stone tools to drones: who invented each one, how it worked and how it was used, with a quiz.", "history of weapons weapons history ancient weapons medieval weapons swords spears bows longbow crossbow catapult trebuchet siege engines armour knights gunpowder cannon musket rifle machine gun tank warship battleship submarine fighter plane bomber missile drone nuclear history military history wars battles timeline quiz"],
    ["surgery-atlas.html", "🩺", "Surgery Atlas", "How operations are done and the history of surgery, with illustrations, steps, recovery, risks and a quiz.", "surgery how surgery is done operations explained history of surgery surgical procedures appendectomy gallbladder hip replacement knee replacement heart surgery bypass heart transplant kidney transplant caesarean c-section cataract surgery lasik keyhole laparoscopic robotic surgery anaesthesia anesthesia lister trepanation medical student quiz"],
    ["medicine-atlas.html", "🦠", "Medicine & Disease Atlas", "Plagues, pandemics, vaccines and medicines through history, from the Black Death to mRNA, with a quiz.", "history of medicine pandemics epidemics plague black death smallpox cholera spanish flu polio hiv aids covid-19 vaccines vaccination jenner pasteur germ theory antibiotics penicillin insulin aspirin dna crispr mrna public health nightingale john snow medical history timeline quiz"],
    ["castle-atlas.html", "🏰", "Castle Atlas", "Castles, walls and forts through history: how they defended, castle parts, famous sieges and a quiz.", "castles castle history medieval castles fortifications forts walls great wall of china hadrians wall motte and bailey keep concentric castle moat drawbridge portcullis gatehouse murder holes siege star fort himeji great zimbabwe crusader castles knights quiz"],
    ["invention-atlas.html", "💡", "Invention Atlas", "The inventions that changed the world, from fire and the wheel to smartphones and AI, with a quiz.", "inventions history of inventions inventors famous inventions wheel writing paper printing press compass steam engine electricity light bulb telephone radio television car airplane computer internet smartphone ai who invented timeline technology history quiz"],
    ["space-atlas.html", "🚀", "Space Atlas", "The history of astronomy and space exploration, from Stonehenge to Apollo, Mars rovers and the Webb telescope.", "space history astronomy history space exploration space race nasa sputnik gagarin apollo 11 moon landing astronauts rockets satellites space station iss hubble james webb telescope mars rover voyager planets galileo copernicus black hole quiz"],
    ["exam-checker.html", "📝", "Exam Checker", "Print answer sheets, photograph each student's paper and download everyone's marks.", "exam checker test marking grading grade answer sheet bubble sheet omr scan photo teacher quiz multiple choice zipgrade gradescope results excel"],
    ["species-atlas.html", "🦋", "Species Atlas", "Look up any animal, plant or fungus: photos, names, classification, status and where it lives, plus a photo quiz.", "species animals plants fungi wildlife nature field guide identify bird mammal insect tree flower mushroom photos scientific name taxonomy classification tree of life kingdom endangered conservation status iucn inaturalist biodiversity quiz"],
    ["biology-map.html", "🧬", "Biology Map", "Tree of life and shared DNA, how DNA is built, gene expression, mutations, evolution and human diversity.", "biology dna genes genetics evolution tree of life species animals human chimpanzee similarity gene expression protein codon mutation natural selection ancestry ethnic groups human diversity migration neanderthal quiz"],
    ["chemistry-map.html", "⚗️", "Chemistry Map", "Interactive periodic table: every element’s atom, forms, uses and compounds, mixing, materials and quizzes.", "chemistry periodic table elements atoms atomic number symbols compounds molecules bonds ionic covalent metals materials alloys steel glass plastic battery molar mass formula calculator science quiz"],
    ["mind-map.html", "🧠", "Mind Map", "Mind maps, flowcharts, sticky notes and a whiteboard to draw on.", "mind map mindmap brainstorm whiteboard flowchart flow chart diagram concept map sticky notes draw sketch outline ideas plan study notes"],
    ["random-forge.html", "🎲", "Random Forge", "Press one button for a random game, picture, story, drawing, website or idea — then build it.", "random generator random idea generator game idea generator random game generator story prompt generator writing prompt drawing prompt generator art prompt random character random business idea website idea creative prompt inspiration surprise me daily challenge lock reroll mashup"],
    ["physics-map.html", "🪐", "Physics Map", "Planets in motion, the history of the universe, black holes and physics theories, with calculators and quizzes.", "physics astronomy space planets solar system universe big bang black holes relativity einstein newton gravity quantum string theory dark matter weight on mars speed of light e=mc2 time dilation calculator science quiz"],
    ["body-map.html", "🫀", "Body Map", "Explore organs, bones, muscles, tendons and skin: how they work, illnesses and care, digestion, fasting and quizzes.", "human body anatomy skeleton bones muscles tendons skin organs biology health illness disease symptoms treatment heart brain lungs liver digestion fasting nutrition quiz"],
    ["flashcard-forge.html", "🗂️", "Flashcard Forge", "AI flashcards, Anki-style spaced repetition, games, stats and share links.", "flashcards flash cards study spaced repetition memorize revise quiz anki quizlet vocabulary cloze matching game stats share"],
    ["jam-forge.html", "🎸", "Jam Forge", "Record several clips and play them side by side or one after another: a band, a duet or a conversation.", "join combine merge existing videos order split screen collab music video band duet acapella multitrack sequence conversation talking frog cartoon clap sync count in play along"],
    ["redact-forge.html", "🕶️", "Redact Forge", "Hide API keys, passwords and personal data in logs before you share them.", "redact anonymize log sanitizer api keys secrets tokens passwords personal data pii mask chatgpt bug report"],
    ["policy-forge.html", "⚖️", "Policy Forge", "Privacy policy, cookie policy, consent banner, terms and disclosures for your website.", "privacy policy gdpr cookie policy cookie banner consent ccpa terms disclaimer affiliate disclosure impressum accessibility statement"],
    ["focus-forge.html", "🍅", "Focus Forge", "Pomodoro focus timer with tasks, calm sounds and daily focus stats.", "focus timer pomodoro study timer productivity concentration deep work break white noise brown noise rain sounds"],
    ["memory-forge.html", "🧠", "Memory Forge", "Memory training with levels: number and symbol cards, timed or untimed, chimp test, pairs, n-back, word lists, memory palace and Major system trainers.", "memory palace method of loci major system spaced repetition techniques word list memory training brain game memorize numbers symbols cards digit span chimp test n-back dual n-back pairs concentration corsi sequence levels timer working memory memory palace"],
    ["paint-forge.html", "🖌️", "Paint Forge", "Edit images with layers in the browser.", ""],
    ["file-forge.html", "🖼️", "Image Forge", "Batch-convert, resize, compress and clean image metadata.", ""],
    ["vector-forge.html", "✒️", "Vector Forge", "Turn a PNG or JPG logo, icon or drawing into a sharp SVG vector.", "vector svg image to svg png to svg jpg to svg vectorize vectorizer trace bitmap potrace logo icon scalable convert"],
    ["regex-forge.html", "🔣", "Regex Forge", "Test regular expressions live, read them in plain English, or let AI write one.", "regex regexp regular expression tester test pattern match replace explain ai generator developer javascript python"],
    ["image-studio.html", "🪄", "Image Studio", "Remove backgrounds with AI, make collages, memes and thumbnails.", ""],
    ["picture-forge.html", "🌄", "Picture Forge", "Turn a written description into an original AI picture.", "text to image art photo illustration gemini"],
    ["everyday-forge.html", "📈", "Everyday Forge", "Loan, savings and percentage calculators, charts, passwords, units and currencies.", "loan calculator mortgage calculator monthly payment amortization schedule compound interest calculator savings calculator investment growth margin calculator markup vat calculator sales tax percentage calculator percent change chart maker password generator unit converter currency converter"],
    ["utility-forge.html", "🧰", "Utility Forge", "JSON viewer and validator, Base64, URL and JWT decoding, lorem ipsum, UUIDs, timestamps and CSV ↔ JSON.", "json viewer json formatter json validator json beautifier pretty print json tree json minify base64 encode decode base64 to image image to base64 url encode url decode jwt decoder lorem ipsum generator placeholder text dummy text uuid generator guid unix timestamp epoch converter csv to json json to csv sha256 checksum hash md5 developer tools"],
    ["dictionary-forge.html", "📖", "Dictionary Forge", "Look up a word in nine languages: meanings, a simple explanation in your language, examples and translations.", "dictionary online dictionary meaning definition what does this word mean define translate translation english spanish french german swedish arabic chinese swahili portuguese pronunciation pinyin ipa synonyms antonyms examples wiktionary vocabulary list word list language learning"],
    ["cube-forge.html", "🧊", "Cube Forge", "Learn to solve a Rubik’s-style cube in 3D: choose 2 to 10 layers or a cuboid, follow the steps, and solve your own cube.", "rubiks cube rubik's cube how to solve a rubik's cube learn to solve cube solver 3x3 solver 2x2 solver 4x4 5x5 6x6 7x7 10x10 big cube cuboid 3x3x2 domino tower floppy cube speedcubing cube timer beginner method layer by layer cube notation algorithms parity twisty puzzle 3d cube simulator virtual cube"],
    ["chess-forge.html", "♟️", "Chess Forge", "Learn chess with lessons and checkmate puzzles, then play the computer at eight levels with a coach that gives advice and feedback.", "chess learn chess how to play chess chess for beginners chess lessons chess rules play chess against computer chess ai chess bot stockfish chess coach chess hints chess puzzles mate in one checkmate puzzles chess tactics fork pin castling en passant promotion pgn chess trainer board game strategy game"],
    ["build-forge.html", "🔧", "Build Forge", "100 puzzles that teach how things work: build a toilet, an air conditioner, a house or a heart, connect it and turn it on.", "how things work puzzle build a toilet how a toilet works how an air conditioner works how a fridge works build a house plumbing electricity wiring for kids water heater boiler heat pump car engine how it works game engineering for kids stem learning machines simple machines lever pulley gears water cycle heart lungs science puzzle game"],
    ["circuit-forge.html", "⚡", "Circuit Forge", "Build circuits with batteries, bulbs, LEDs, switches and motors, watch the current flow and read volts and amps.", "circuit simulator online free electric circuit simulator for beginners build a circuit electricity for kids series and parallel circuits ohm's law voltage current resistance battery bulb led resistor switch motor buzzer short circuit physics electronics learn electronics breadboard"],
    ["graph-forge.html", "📈", "Graph Forge", "Type a formula and see its graph: drag sliders, find zeros and turning points, and learn with match-the-graph challenges.", "graphing calculator online free graph a function plot function grapher graph maker y = mx + b slope intercept parabola quadratic sine wave exponential function zeros roots turning points intersection table of values sliders math algebra functions desmos alternative"],
    ["speak-forge.html", "🗣️", "Speak Forge", "Practise pronunciation in ten languages: hear it, say it and get a score with the words you missed marked.", "pronunciation practice online free pronunciation checker speak english practice speaking accent training say it and get a score speech recognition pronunciation test english spanish french german portuguese swedish swahili arabic japanese japanese pitch accent chinese mandarin tones tone trainer thai tones chinese tones vietnamese tones cantonese tones pitch accent intonation ai tutor minimal pairs ship sheep listen and repeat language learning"],
    ["sign-forge.html", "🤟", "Sign Forge", "Learn the ASL sign language alphabet: every letter drawn and explained, and a camera coach that checks each finger.", "sign language alphabet asl alphabet learn sign language fingerspelling american sign language letters hand signs abc learn asl online free sign language for beginners deaf camera hand tracking practise sign language spell your name in sign language"],
    ["sing-forge.html", "🎤", "Sing Forge", "See your singing pitch live, find your vocal range and voice type, and train to sing in tune with notes, intervals and melodies.", "learn to sing singing practice sing in tune pitch trainer vocal range test what is my vocal range voice type soprano alto tenor baritone bass pitch detector singing app free ear training intervals sing along melody karaoke pitch warm up vocal exercises"],
    ["plane-forge.html", "✈️", "Plane Forge", "Design an airplane and its engine, and see stall speed, take-off, climb, ceiling, range and stability.", "airplane design aircraft design plane builder build a plane design an airplane aeroplane wing design glider microlight ultralight cessna trainer bush plane aerobatic turboprop business jet electric plane stall speed takeoff distance rate of climb service ceiling cruise speed range glide ratio lift drag thrust propeller engine static margin center of gravity aerodynamics flight physics"],
    ["motor-forge.html", "🏎️", "Motor Forge", "Design a car or motorcycle, build its engine, and see 0–100, top speed, grip and fuel use.", "car design car builder build a car design a motorcycle motorbike builder engine builder engine simulator build an engine horsepower torque curve dyno bore stroke compression ratio turbo supercharger v8 v12 boxer 0-100 0-60 quarter mile top speed acceleration calculator gear ratio calculator fuel consumption range electric car ev motorcycle superbike scooter cruiser dirt bike drag race car physics"],
    ["puzzle-forge.html", "🧩", "Puzzle Forge", "Word scramble, sudoku and crosswords in nine languages — or made from your own word list.", "puzzle games word scramble word jumble unscramble anagram sudoku 4x4 6x6 9x9 sudoku printable crossword crossword maker crossword generator make your own crossword spelling list vocabulary game word games spanish french german swedish arabic chinese swahili portuguese language learning kids brain games"],
    ["cipher-forge.html", "🕵️", "Cipher Forge", "Make and crack secret codes, and hide messages inside photos.", "secret code cipher decoder encoder caesar shift cipher rot13 atbash vigenere morse code translator pigpen number code a1z26 binary phone keypad rail fence decode crack hidden message steganography hide message in photo spy kids puzzle escape room"],
    ["go-forge.html", "⚫", "Go Forge", "Learn Go with interactive lessons, then play the computer at six levels with advice and feedback on every move.", "go baduk weiqi igo board game learn go how to play go go rules go tutorial go lessons play go against computer go ai go bot capture go atari go tsumego life and death ladder ko 9x9 13x13 19x19 sgf strategy game brain game"],
    ["letter-forge.html", "✉️", "Letter Forge", "Explain a confusing letter in plain words: how urgent it is, deadlines, what to do and a reply.", "explain this letter explain my letter what does this letter mean letter explainer bill explained council tax letter tax letter irs letter hmrc letter skatteverket landlord letter eviction notice parking fine debt collection letter final notice medical bill explained insurance letter bank letter legal letter court letter immigration letter benefits letter school letter plain english translate letter scam check deadline reply to letter ask for more time payment plan letter ai privacy hide personal details"],
    ["afford-forge.html", "💸", "Afford Forge", "Can I afford it? Check a car, a baby, a move or quitting your job against your own numbers.", "can i afford it affordability calculator can i afford a car car affordability calculator total cost of owning a car can i afford a baby cost of having a baby parental leave budget can i afford to quit my job career break sabbatical runway calculator emergency fund how many months savings last can i afford to move rent affordability can i afford a house mortgage down payment part time budget big purchase life decision budget planner what if calculator personal finance money planner"],
    ["visit-forge.html", "🩺", "Visit Forge", "Get ready for a doctor's visit: symptoms, medicines and your top questions on one page.", "doctor appointment prep doctor visit checklist prepare for doctor appointment questions to ask your doctor symptom tracker symptom diary symptom timeline medication list allergies health summary one page patient summary gp appointment specialist appointment chronic illness pain scale caregiver parent child visit notes after appointment printable pdf private"],
    ["typing-test.html", "⌨️", "Typing Forge", "Typing speed test with a certificate, plus 10-key, data entry, transcription and other job skills tests.", "typing test typing speed test wpm words per minute test how fast can i type typing certificate typing test certificate for job 10 key test ten key test kph keystrokes per hour data entry test alphanumeric data entry practice test transcription test audio typing test clerical test clerical checking test proofreading test pre-employment test job skills test civil service test learn to type touch typing typing lessons typing practice keyboard practice"],
    ["passport-photo.html", "🛂", "Passport Photo Forge", "Make passport, visa and ID photos for any country, with a free printable 4×6 sheet. Your photo stays on your device.", "passport photo passport photo maker passport photo online free 2x2 photo 2x2 inch photo 35x45 photo biometric photo visa photo schengen visa photo us passport photo uk passport photo india passport photo canada passport photo china visa photo id photo id card photo driving licence photo photo for application print passport photos 4x6 passport photo sheet white background remove background passport size photo resize photo for passport"],
    ["grow-forge.html", "🌱", "Grow Forge", "Learn how to grow tomatoes, vegetables, fruit, herbs and plants at home or in nature, with and without equipment.", "grow vegetables how to grow tomatoes grow food at home gardening for beginners vegetable garden grow herbs indoors balcony garden container gardening pots growing guide when to plant sowing calendar planting calendar seed starting seedlings hydroponics grow lights greenhouse without equipment compost companion planting three sisters permaculture pests plant diseases fertiliser harvest potatoes peppers chilli lettuce strawberries lemon tree avocado from seed houseplants succulents mushrooms grow oyster mushrooms plant trees wildflower meadow microgreens cassava banana garden planner"],
    ["theory-forge.html", "🎼", "Theory Forge", "Learn music theory with lessons, scales, chords, tabs and songs, on instruments you can play and hear.", "music theory learn music theory online free scales chords tabs guitar tab bass tab ukulele chords mandolin violin piano lessons how to read sheet music notes on the staff intervals circle of fifths key signature chord progressions roman numerals major scale minor scale pentatonic blues scale modes dorian mixolydian ear training interval trainer chord finder scale finder virtual piano virtual guitar play along songs for beginners transpose capo improvise jam backing track"],
    ["tune-forge.html", "🎸", "Tune Forge", "Tune guitar, bass, ukulele, violin and more, keep time with a metronome, and see when it gets too loud for your ears.", "tuner guitar tuner online tuner bass tuner ukulele tuner violin tuner cello viola mandolin banjo chromatic tuner drop d dadgad open g tuning pitch a440 432 hz metronome tap tempo bpm speed trainer gap trainer time signature decibel meter db meter sound level meter noise meter spl hearing protection too loud ear safety noise dose recording level clipping reference tone pitch pipe drone intonation practice musician"],
    ["noise-forge.html", "🌧️", "Noise Forge", "White, pink and brown noise mixed with rain, ocean, fire and birds — and what each sound does.", "white noise pink noise brown noise blue noise violet noise grey noise green noise noise machine sound machine rain sounds thunderstorm ocean waves wind stream campfire birds crickets fan heartbeat binaural beats sleep sounds baby sleep tinnitus relief adhd focus sounds relaxing sounds ambient mixer sleep timer"],
    ["calendar-forge.html", "📅", "Calendar Forge", "A calendar for family, school, club or work: repeating events, birthdays, reminders, holidays, printing and sharing.", "calendar online calendar free calendar family calendar shared calendar school calendar class calendar team calendar club calendar planner monthly planner weekly planner agenda year planner printable calendar wall calendar print calendar 2027 calendar with holidays public holidays week numbers birthday calendar birthday reminder reminders repeating events recurring events countdown days until ics import ics export google calendar outlook calendar apple calendar sync calendar with phone shift calendar training schedule"],
    ["timer-forge.html", "⏱️", "Timer Forge", "Interval, countdown and stopwatch timer for workouts, study and meditation: beeps every minute, a voice coach and music.", "timer interval timer hiit timer tabata timer emom timer workout timer gym timer boxing timer round timer countdown timer stopwatch lap timer race timer relay timer handicap race personal best chess clock turn timer board game timer quiz timer circuit timer station rotation pe class timer visual timer for kids homework timer screen time timer running race timing multiple runners stopwatch sports day timer split times study timer exam timer meditation timer breathing timer beep every minute minute beeper timer with music timer with sound voice timer running intervals plank timer tea timer egg timer kitchen timer"],
    ["quiz-forge.html", "🏆", "Quiz Forge", "A live quiz from your own questions: the big screen asks, everyone answers on a phone, with teams and a podium.", "quiz maker live quiz kahoot alternative quizizz alternative classroom quiz game team quiz pub quiz trivia multiple choice true or false poll buzzer phones big screen questions teacher test exam revision times tables"],
    ["party-forge.html", "🎉", "Party Forge", "A party game on the big screen with phones as controllers: draw and guess, funny sentences, who wrote that.", "party game bluff game word game fake definitions games for party phone controller phones as controllers play on tv game night family game drawing game draw and guess guess the drawing finish the sentence who wrote it icebreaker ice breaker classroom game team building birthday party multiplayer qr code join"],
    ["airband-forge.html", "🥁", "Air Band", "Play drums, a harp, chimes and chords in the air: your webcam sees your hands. With a backing band and recording.", "air drums rhythm game song game air guitar air instruments webcam music play music with hands hand tracking virtual drums online drums theremin online harp virtual instrument motion music gesture music kids music camera game chimes chords backing track"],
    ["stopmotion-forge.html", "🧸", "Stop Motion Forge", "Make a stop motion film with your phone or webcam: onion skin, speed, titles and music, saved as an MP4.", "add voice to stop motion stop motion stop motion maker stop motion animation stop motion studio claymation clay animation lego animation brick film onion skin animation frame by frame time lapse timelapse photo to video film making kids school project toys"],
    ["recipe-forge.html", "🧑‍🍳", "Recipe Forge", "Do the same steps to a whole folder of photos: cut out, resize, price tag, watermark — back in one ZIP.", "logo on photos logo watermark batch photo editor bulk image editor bulk resize batch resize images batch watermark bulk watermark batch remove background bulk background remover price tag on photo etsy photos ebay photos vinted photos shopify product photos product photography compress images to 200kb rename photos automation workflow"],
    ["pocketbook-forge.html", "📖", "Pocket Book Forge", "Turn one sheet of paper into a tiny 8-page book with your photos, drawings and words. Print, fold, one cut.", "bedtime story generator personalised story mini book zine maker mini zine template one page zine folding book pocket book 8 page book printable mini book tiny book kids book maker make a book photo book small foldable booklet pocketmod story book for children class craft paper craft"],
    ["coloring-forge.html", "🖍️", "Coloring Forge", "3,000+ printable coloring pictures, tracing sheets, Chinese writing practice, paint by numbers and mazes.", "coloring pages free coloring pictures animals dinosaur unicorn flags of the world printable coloring book kids colouring pages worksheet letter tracing alphabet tracing name tracing handwriting practice chinese characters hanzi practice stroke order mi grid japanese hiragana korean hangul paint by numbers photo to coloring page mandala maze generator preschool kindergarten homeschool teacher colour online color on screen finger painting tablet glitter stamps paint together two devices class wall mural poster large print tiled certificate diploma for pupils school logo"],
    ["markdown-forge.html", "📝", "Markdown Forge", "Write Markdown with a live preview, paste from Word, and export to .md, HTML or PDF.", "markdown editor online markdown live preview md editor readme editor github markdown markdown to html markdown to pdf word to markdown html to markdown docx to markdown text editor notes writing table generator task list"],
    ["site-checkup.html", "✅", "Website Checkup", "Check HTML for SEO and accessibility problems.", ""],
    ["project-hub.html", "🗂️", "Project Hub", "Manage and back up projects stored on this device.", ""],
    ["model-forge.html", "🧊", "Model Forge", "Design 3D models and printable forms.", ""],
    ["cad-forge.html", "🏠", "CAD Forge", "Draw a floor plan and get a 3D house, drawings and a material list.", "cad house building design floor plan architecture walls roof framing elevation dxf blueprint furniture room planner sofa bed kitchen layout wheelchair accessible walk through 3d floor plan photo trace two floors upstairs stairs second storey spiral staircase railing banister stair calculator riser tread building code baby gate child safety headroom stairwell opening attic loft sloping roof height knee wall dormer roof window skylight attic furniture section cut drawing"],
    ["boat-forge.html", "⛵", "Boat Forge", "Design a boat hull, see it float in 3D, check stability and speed, and get plywood panels.", "boat design hull designer build a boat naval architecture dinghy skiff canoe kayak sailboat catamaran pontoon stitch and glue plywood panels lines plan hydrostatics stability displacement 3d dxf stl"],
    ["palette-forge.html", "🌈", "Palette Forge", "Build accessible color palettes, take colors from a photo, and make CSS gradients and shadows.", "color palette generator palette from image photo colors extract colors color picker css gradient generator linear gradient radial gradient background gradient box shadow generator css shadow contrast checker wcag accessibility"],
    ["qr-forge.html", "▦", "QR Forge", "Create downloadable QR codes.", ""],
    ["screen-forge.html", "🤝", "Screen Share Forge", "Get live remote help.", ""],
    ["meet-forge.html", "👥", "Meet Forge", "Host group video rooms and topic communities.", ""],
    ["templates.html", "🧰", "Templates", "Ready-made starting points for the tools.", "templates starter examples"],
    ["sample-viewer.html", "🎬", "Samples & video guides", "Watch every tool being used and open the sample it made.", "samples videos tutorials guides help"],
    ["how-its-built.html", "🏗️", "How MigaBuilder is built", "The setup behind the site: one owner, Claude and automatic checks.", "about how it is built made claude ai setup guide behind the scenes open source"],
    ["feedback.html", "💬", "Send feedback", "Report a bug or suggest an idea.", "feedback bug report idea contact help"]
  ];
  const SYN = { site: 'website web page', web: 'website', homepage: 'website', resume: 'cv', photo: 'image picture', pic: 'image', movie: 'video', film: 'video', clip: 'video',
    mp4: 'video', mp3: 'audio', sound: 'audio music', song: 'music', voice: 'audio record talk', sign: 'signature pdf', scan: 'ocr', bill: 'invoice', receipt: 'invoice',
    deck: 'slide powerpoint', ppt: 'slide powerpoint', play: 'game', draw: 'paint', '3d': 'model cad', house: 'cad', map: 'geography', quiz: 'flashcard geography',
    translate: 'clip grammar', chat: 'bot meet', letter: 'writing document', word: 'document writing', gif: 'media convert', compress: 'pdf media' };
  const HISTORY = 'migabuilder-tool-history';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  // Remember this visit so the palette (and the home page's "Recently used") can offer it first.
  if (TOOLS.some(t => t[0] === here)) {
    try { const h = read(HISTORY).filter(x => x !== here); h.unshift(here); localStorage.setItem(HISTORY, JSON.stringify(h.slice(0, 12))); } catch (e) {}
  }

  // ---------- install as an app (PWA) ----------
  let installEvent = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; document.dispatchEvent(new CustomEvent('miga-installable')); });
  window.addEventListener('appinstalled', () => { installEvent = null; document.dispatchEvent(new CustomEvent('miga-installable')); });
  async function install() {
    if (installEvent) { installEvent.prompt(); try { await installEvent.userChoice; } catch (e) {} installEvent = null; document.dispatchEvent(new CustomEvent('miga-installable')); return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    alert(standalone() ? 'MigaBuilder is already installed and running as an app.' : ios
      ? 'On iPhone or iPad: tap the Share button in Safari, then “Add to Home Screen”. MigaBuilder then opens like an app and the tools you have used work offline.'
      : 'Use your browser menu: “Install MigaBuilder…” or “Add to Home screen”. (In Chrome and Edge it is also the small install icon at the right of the address bar.) Tools you have opened once then work offline.');
  }
  window.MigaInstall = { install, available: () => !!installEvent, installed: standalone };
  async function saveOffline() {
    const sw = 'serviceWorker' in navigator && await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 3000))]);
    if (!sw || !sw.active) { alert('Offline saving needs a browser with service workers, on https://migabuilder.com.'); return; }
    const toast = document.createElement('div');
    toast.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:10001;background:#0E2A47;color:#EDEAE0;border:1px solid rgba(111,209,224,.5);border-radius:10px;padding:10px 14px;font:14px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)';
    toast.textContent = '⏳ Saving ' + TOOLS.length + ' tools for offline use…';
    document.body.appendChild(toast);
    const ch = new MessageChannel();
    ch.port1.onmessage = e => {
      toast.textContent = '✓ ' + e.data.saved + ' of ' + e.data.total + ' tools saved. They now open without internet (AI features and big add-ons still need one online visit).';
      setTimeout(() => toast.remove(), 7000);
    };
    sw.active.postMessage({ type: 'precache', urls: ['/', '/index.html'].concat(TOOLS.map(t => '/' + t[0])) }, [ch.port2]);
  }

  // ---------- palette UI ----------
  const css = '.mp-back{position:fixed;inset:0;z-index:10000;background:rgba(4,12,20,.55);backdrop-filter:blur(3px);display:flex;justify-content:center;align-items:flex-start;padding:12vh 12px 12px}' +
    '.mp-box{width:min(620px,100%);background:#0E2A47;color:#EDEAE0;border:1px solid rgba(111,209,224,.4);border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.5);overflow:hidden;font:15px "IBM Plex Sans",system-ui,sans-serif}' +
    '.mp-box input{width:100%;box-sizing:border-box;background:transparent;border:0;border-bottom:1px solid rgba(111,209,224,.25);color:#EDEAE0;font:inherit;font-size:17px;padding:16px 18px;outline:none}' +
    '.mp-box input::placeholder{color:rgba(237,234,224,.45)}' +
    '.mp-list{max-height:min(420px,60vh);overflow:auto;margin:0;padding:6px;list-style:none}' +
    '.mp-list li{display:flex;gap:12px;align-items:center;padding:9px 12px;border-radius:8px;cursor:pointer}' +
    '.mp-list li[aria-selected=true]{background:rgba(111,209,224,.16)}' +
    '.mp-list .mp-ic{width:28px;text-align:center;font-size:19px;flex:none}.mp-list b{font-weight:600}.mp-list small{display:block;color:rgba(237,234,224,.6);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.mp-list .mp-txt{min-width:0;flex:1}.mp-list .mp-tag{font-size:11px;color:#6FD1E0;border:1px solid rgba(111,209,224,.35);border-radius:999px;padding:1px 7px;flex:none}' +
    '.mp-head{padding:8px 12px 2px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:rgba(237,234,224,.45);cursor:default!important}' +
    '.mp-foot{display:flex;gap:14px;flex-wrap:wrap;padding:8px 14px;border-top:1px solid rgba(111,209,224,.18);font-size:11.5px;color:rgba(237,234,224,.5)}.mp-foot kbd{font:inherit;border:1px solid rgba(237,234,224,.3);border-radius:4px;padding:0 5px}' +
    '.mp-empty{padding:18px;color:rgba(237,234,224,.6);text-align:center}';
  let back = null, input, list, items = [], sel = 0, lastFocus = null;
  function actions() {
    const a = [];
    const theme = document.querySelector('.miga-theme');
    if (theme) a.push({ icon: '🌓', name: 'Switch dark / light mode', desc: 'Easier on the eyes at night', words: 'dark light theme night mode', run: () => theme.click() });
    const kb = Array.from(document.querySelectorAll('.miga-bar button')).find(b => /Keyboard/.test(b.textContent));
    if (kb) a.push({ icon: '⌨️', name: 'Open the on-screen keyboard', desc: 'Type in Arabic, Russian, Chinese, Hindi, Korean, accents…', words: 'keyboard language alphabet type accents', run: () => kb.click() });
    if (!standalone()) a.push({ icon: '📲', name: 'Install MigaBuilder as an app', desc: installEvent ? 'Adds it to your computer or phone — works offline' : 'Add it to your home screen or desktop — works offline', words: 'install app pwa offline desktop home screen download', run: install });
    a.push({ icon: '✈️', name: 'Save every tool for offline use', desc: 'Download all tool pages now so they open on a plane or with no signal', words: 'offline save cache download airplane plane no internet', run: saveOffline });
    if (here !== 'index.html') a.push({ icon: '🏠', name: 'All tools (home page)', desc: 'Browse every tool by category', words: 'home all tools start index', go: 'index.html' });
    return a;
  }
  function score(item, words) {
    if (!words.length) return 1;
    const name = item.name.toLowerCase(), hay = (item.name + ' ' + item.desc + ' ' + (item.words || '')).toLowerCase();
    let total = 0;
    for (const w of words) {
      let s = 0;
      if (name.startsWith(w)) s = 12; else if (name.split(/\s+/).some(x => x.startsWith(w))) s = 10;
      else if (hay.includes(w)) s = 6;
      else if ((SYN[w] || '').split(' ').some(x => x && hay.includes(x))) s = 5;
      else { let i = 0; for (const ch of name) if (ch === w[i]) i++; if (w.length >= 2 && i === w.length) s = 3; } // letters in order: "wbb" → Website Builder
      if (!s) return 0;
      total += s;
    }
    return total;
  }
  function build() {
    const q = input.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const tools = TOOLS.map(t => ({ icon: t[1], name: t[2], desc: t[3], words: t[4] + ' ' + t[0].replace(/[-.]/g, ' '), go: t[0] }));
    const recent = read(HISTORY).filter(h => h !== here);
    const rank = it => { const r = recent.indexOf(it.go); return r < 0 ? 99 : r; };
    let groups;
    if (!words.length) {
      const rec = recent.map(h => tools.find(t => t.go === h)).filter(Boolean).slice(0, 5);
      groups = [['Recent', rec], ['Actions', actions()], ['All tools', tools.filter(t => !rec.includes(t))]];
    } else {
      const found = tools.concat(actions()).map(it => ({ it, s: score(it, words) })).filter(x => x.s > 0)
        .sort((a, b) => b.s - a.s || rank(a.it) - rank(b.it) || a.it.name.localeCompare(b.it.name)).map(x => x.it);
      groups = [['Results', found]];
    }
    items = []; list.innerHTML = '';
    groups.forEach(([title, arr]) => {
      if (!arr.length) return;
      if (!words.length) { const h = document.createElement('li'); h.className = 'mp-head'; h.textContent = title; h.setAttribute('role', 'presentation'); list.appendChild(h); }
      arr.forEach(it => {
        const li = document.createElement('li'); li.setAttribute('role', 'option'); li.id = 'mp-o' + items.length;
        li.innerHTML = '<span class="mp-ic"></span><span class="mp-txt"><b></b><small></small></span>' + (it.go === here ? '<span class="mp-tag">you are here</span>' : it.run ? '<span class="mp-tag">action</span>' : '');
        li.querySelector('.mp-ic').textContent = it.icon; li.querySelector('b').textContent = it.name; li.querySelector('small').textContent = it.desc;
        const n = items.length; li.addEventListener('mousemove', () => { if (sel !== n) { sel = n; mark(); } });
        li.addEventListener('click', e => choose(n, e.ctrlKey || e.metaKey || e.button === 1));
        items.push({ it, li }); list.appendChild(li);
      });
    });
    if (!items.length) list.innerHTML = '<li class="mp-empty" role="presentation">No tool matches “' + q.replace(/[<>&]/g, '') + '”. Try “pdf”, “video”, “cv” or “game”.</li>';
    sel = 0; mark();
  }
  function mark() {
    items.forEach((x, i) => x.li.setAttribute('aria-selected', String(i === sel)));
    const cur = items[sel]; if (cur) { cur.li.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', cur.li.id); }
  }
  function choose(i, newTab) {
    const x = items[i]; if (!x) return;
    close();
    if (x.it.run) { x.it.run(); return; }
    if (newTab) window.open(x.it.go, '_blank', 'noopener'); else location.href = x.it.go;
  }
  function open() {
    if (back) return;
    if (!document.getElementById('mp-style')) { const st = document.createElement('style'); st.id = 'mp-style'; st.textContent = css; document.head.appendChild(st); }
    lastFocus = document.activeElement;
    back = document.createElement('div'); back.className = 'mp-back';
    back.innerHTML = '<div class="mp-box" role="dialog" aria-modal="true" aria-label="Jump to a tool"><input type="text" role="combobox" aria-expanded="true" aria-controls="mp-list" aria-autocomplete="list" placeholder="Search tools and actions — try “web”, “pdf”, “game”…" autocomplete="off" spellcheck="false" data-no-autosave>' +
      '<ul class="mp-list" id="mp-list" role="listbox"></ul><div class="mp-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> new tab</span><span><kbd>Esc</kbd> close</span></div></div>';
    document.body.appendChild(back);
    input = back.querySelector('input'); list = back.querySelector('.mp-list');
    back.addEventListener('mousedown', e => { if (e.target === back) close(); });
    input.addEventListener('input', build);
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(sel, e.ctrlKey || e.metaKey); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') e.preventDefault();
    });
    build(); input.focus();
  }
  function close() {
    if (!back) return;
    back.remove(); back = null;
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); back ? close() : open(); }
  });
  window.MigaPalette = { open, close };

  // ---------- "What to try next" after a download ----------
  // When a tool hands the visitor a file, suggest the tools people usually need next
  // (an invoice → a contract or a logo). Shown once per page visit, closes itself.
  const NEXT = {
    'website-builder.html': ['logo-forge.html', 'policy-forge.html', 'site-checkup.html'],
    'game-forge.html': ['3d-game-forge.html', 'music-forge.html', 'picture-forge.html'],
    '3d-game-forge.html': ['game-forge.html', 'music-forge.html', 'model-forge.html'],
    'cartoon-forge.html': ['3d-cartoon.html', 'voice-forge.html', 'merge-forge.html'],
    '3d-cartoon.html': ['cartoon-forge.html', 'music-forge.html', 'clip-forge.html'],
    'app-forge.html': ['bug-scanner.html', 'website-builder.html', 'logo-forge.html'],
    'bot-forge.html': ['website-builder.html', 'policy-forge.html', 'site-checkup.html'],
    'bug-scanner.html': ['code-forge.html', 'regex-forge.html', 'redact-forge.html'],
    'video-forge.html': ['music-forge.html', 'clip-forge.html', 'merge-forge.html'],
    'talk-forge.html': ['voice-forge.html', 'clip-forge.html', 'post-forge.html'],
    'clip-forge.html': ['media-convert.html', 'post-forge.html', 'music-forge.html'],
    'merge-forge.html': ['clip-forge.html', 'music-forge.html', 'media-convert.html'],
    'music-forge.html': ['audio-forge.html', 'merge-forge.html', 'video-forge.html'],
    'record-forge.html': ['clip-forge.html', 'media-convert.html', 'voice-forge.html'],
    'media-convert.html': ['clip-forge.html', 'audio-forge.html', 'merge-forge.html'],
    'random-forge.html': ['3d-game-forge.html', 'picture-forge.html', 'mind-map.html'],
    'voice-forge.html': ['audio-forge.html', 'talk-forge.html', 'merge-forge.html'],
    'audio-forge.html': ['music-forge.html', 'voice-forge.html', 'media-convert.html'],
    'logo-forge.html': ['palette-forge.html', 'website-builder.html', 'invoice-forge.html'],
    'slide-forge.html': ['picture-forge.html', 'pdf-forge.html', 'record-forge.html'],
    'invoice-forge.html': ['contract-forge.html', 'logo-forge.html', 'pdf-edit-forge.html'],
    'contract-forge.html': ['pdf-edit-forge.html', 'invoice-forge.html', 'policy-forge.html'],
    'cv-forge.html': ['writing-forge.html', 'grammar-forge.html', 'pattern-lab.html'],
    'name-forge.html': ['logo-forge.html', 'website-builder.html', 'palette-forge.html'],
    'post-forge.html': ['repurpose-forge.html', 'picture-forge.html', 'image-studio.html'],
    'repurpose-forge.html': ['post-forge.html', 'voice-forge.html', 'slide-forge.html'],
    'form-forge.html': ['policy-forge.html', 'qr-forge.html', 'utility-forge.html'],
    'document-forge.html': ['pdf-forge.html', 'pdf-compress.html', 'ocr-forge.html'],
    'pdf-forge.html': ['pdf-compress.html', 'pdf-edit-forge.html', 'ocr-forge.html'],
    'pdf-edit-forge.html': ['pdf-forge.html', 'pdf-compress.html', 'contract-forge.html'],
    'pdf-compress.html': ['pdf-forge.html', 'pdf-edit-forge.html', 'document-forge.html'],
    'ocr-forge.html': ['grammar-forge.html', 'document-forge.html', 'text-compare.html'],
    'grammar-forge.html': ['text-compare.html', 'writing-forge.html', 'voice-forge.html'],
    'text-compare.html': ['grammar-forge.html', 'redact-forge.html', 'utility-forge.html'],
    'geo-forge.html': ['flashcard-forge.html', 'idea-atlas.html', 'physics-map.html'],
    'reasoning-test.html': ['pattern-lab.html', 'memory-forge.html', 'big-five.html'],
    'pattern-lab.html': ['reasoning-test.html', 'cv-forge.html', 'strength-compass.html'],
    'strength-compass.html': ['big-five.html', 'cv-forge.html', 'focus-forge.html'],
    'big-five.html': ['strength-compass.html', 'reasoning-test.html', 'focus-forge.html'],
    'code-forge.html': ['bug-scanner.html', 'regex-forge.html', 'app-forge.html'],
    'alphabet-forge.html': ['flashcard-forge.html', 'voice-forge.html', 'memory-forge.html'],
    'idea-atlas.html': ['geo-forge.html', 'flashcard-forge.html', 'physics-map.html'],
    'psychology-atlas.html': ['idea-atlas.html', 'big-five.html', 'flashcard-forge.html'],
    'weapons-atlas.html': ['castle-atlas.html', 'invention-atlas.html', 'space-atlas.html'],
    'surgery-atlas.html': ['body-map.html', 'medicine-atlas.html', 'visit-forge.html'],
    'medicine-atlas.html': ['surgery-atlas.html', 'body-map.html', 'biology-map.html'],
    'castle-atlas.html': ['weapons-atlas.html', 'cad-forge.html', 'geo-forge.html'],
    'invention-atlas.html': ['space-atlas.html', 'physics-map.html', 'weapons-atlas.html'],
    'space-atlas.html': ['physics-map.html', 'invention-atlas.html', 'geo-forge.html'],
    'exam-checker.html': ['flashcard-forge.html', 'form-forge.html', 'pdf-forge.html'],
    'species-atlas.html': ['biology-map.html', 'flashcard-forge.html', 'geo-forge.html'],
    'biology-map.html': ['body-map.html', 'chemistry-map.html', 'physics-map.html'],
    'chemistry-map.html': ['physics-map.html', 'biology-map.html', 'flashcard-forge.html'],
    'physics-map.html': ['chemistry-map.html', 'biology-map.html', 'flashcard-forge.html'],
    'mind-map.html': ['slide-forge.html', 'flashcard-forge.html', 'document-forge.html'],
    'body-map.html': ['biology-map.html', 'chemistry-map.html', 'flashcard-forge.html'],
    'flashcard-forge.html': ['memory-forge.html', 'focus-forge.html', 'exam-checker.html'],
    'go-forge.html': ['memory-forge.html', 'reasoning-test.html', 'game-forge.html'],
    'letter-forge.html': ['redact-forge.html', 'ocr-forge.html', 'contract-forge.html'],
    'afford-forge.html': ['everyday-forge.html', 'invoice-forge.html', 'letter-forge.html'],
    'visit-forge.html': ['body-map.html', 'letter-forge.html', 'focus-forge.html'],
    'typing-test.html': ['reasoning-test.html', 'cv-forge.html', 'focus-forge.html'],
    'passport-photo.html': ['image-studio.html', 'file-forge.html', 'form-forge.html'],
    'grow-forge.html': ['species-atlas.html', 'biology-map.html', 'focus-forge.html'],
    'theory-forge.html': ['tune-forge.html', 'music-forge.html', 'jam-forge.html'],
    'tune-forge.html': ['audio-forge.html', 'noise-forge.html', 'music-forge.html'],
    'noise-forge.html': ['focus-forge.html', 'audio-forge.html', 'music-forge.html'],
    'calendar-forge.html': ['focus-forge.html', 'timer-forge.html', 'meet-forge.html'],
    'timer-forge.html': ['focus-forge.html', 'noise-forge.html', 'music-forge.html'],
    'quiz-forge.html': ['party-forge.html', 'flashcard-forge.html', 'reasoning-test.html'],
    'party-forge.html': ['quiz-forge.html', 'flashcard-forge.html', 'airband-forge.html'],
    'airband-forge.html': ['music-forge.html', 'sing-forge.html', 'party-forge.html'],
    'stopmotion-forge.html': ['cartoon-forge.html', 'music-forge.html', 'clip-forge.html'],
    'recipe-forge.html': ['image-studio.html', 'background-forge.html', 'file-forge.html'],
    'pocketbook-forge.html': ['coloring-forge.html', 'paint-forge.html', 'design-forge.html'],
    'jam-forge.html': ['merge-forge.html', 'clip-forge.html', 'audio-forge.html'],
    'redact-forge.html': ['bug-scanner.html', 'text-compare.html', 'policy-forge.html'],
    'policy-forge.html': ['website-builder.html', 'contract-forge.html', 'site-checkup.html'],
    'memory-forge.html': ['flashcard-forge.html', 'reasoning-test.html', 'focus-forge.html'],
    'paint-forge.html': ['image-studio.html', 'file-forge.html', 'vector-forge.html'],
    'file-forge.html': ['image-studio.html', 'vector-forge.html', 'pdf-forge.html'],
    'vector-forge.html': ['logo-forge.html', 'palette-forge.html', 'file-forge.html'],
    'image-studio.html': ['picture-forge.html', 'file-forge.html', 'post-forge.html'],
    'picture-forge.html': ['image-studio.html', 'video-forge.html', 'vector-forge.html'],
    'everyday-forge.html': ['slide-forge.html', 'utility-forge.html', 'qr-forge.html'],
    'utility-forge.html': ['markdown-forge.html', 'regex-forge.html', 'text-compare.html'],
    'markdown-forge.html': ['writing-forge.html', 'utility-forge.html', 'document-forge.html'],
    'dictionary-forge.html': ['puzzle-forge.html', 'grammar-forge.html', 'flashcard-forge.html'],
    'cube-forge.html': ['puzzle-forge.html', 'memory-forge.html', 'go-forge.html'],
    'chess-forge.html': ['go-forge.html', 'cube-forge.html', 'memory-forge.html'],
    'build-forge.html': ['circuit-forge.html', 'invention-atlas.html', 'physics-map.html'],
    'circuit-forge.html': ['physics-map.html', 'graph-forge.html', 'sim-forge.html'],
    'graph-forge.html': ['physics-map.html', 'circuit-forge.html', 'exam-checker.html'],
    'speak-forge.html': ['alphabet-forge.html', 'dictionary-forge.html', 'sign-forge.html'],
    'sign-forge.html': ['speak-forge.html', 'alphabet-forge.html', 'flashcard-forge.html'],
    'sing-forge.html': ['tune-forge.html', 'theory-forge.html', 'music-forge.html'],
    'plane-forge.html': ['motor-forge.html', 'boat-forge.html', 'sim-forge.html'],
    'motor-forge.html': ['plane-forge.html', 'boat-forge.html', 'sim-forge.html'],
    'puzzle-forge.html': ['dictionary-forge.html', 'memory-forge.html', 'reasoning-test.html'],
    'cipher-forge.html': ['ocr-forge.html', 'qr-forge.html', 'utility-forge.html'],
    'coloring-forge.html': ['alphabet-forge.html', 'picture-forge.html', 'paint-forge.html'],
    'site-checkup.html': ['website-builder.html', 'policy-forge.html', 'palette-forge.html'],
    'model-forge.html': ['cad-forge.html', '3d-game-forge.html', 'boat-forge.html'],
    'cad-forge.html': ['model-forge.html', 'boat-forge.html', 'pdf-forge.html'],
    'boat-forge.html': ['cad-forge.html', 'model-forge.html', 'physics-map.html'],
    'palette-forge.html': ['logo-forge.html', 'website-builder.html', 'site-checkup.html'],
    'qr-forge.html': ['logo-forge.html', 'form-forge.html', 'invoice-forge.html'],
    'meet-forge.html': ['screen-forge.html', 'record-forge.html', 'slide-forge.html']
  };
  const POPULAR = ['pdf-forge.html', 'cv-forge.html', 'image-studio.html', 'invoice-forge.html', 'media-convert.html'];
  let nextShown = false;
  function showNext() {
    if (nextShown || !TOOLS.some(t => t[0] === here) || here === 'project-hub.html' || here === 'index.html') return;
    nextShown = true;
    const picks = (NEXT[here] || POPULAR).concat(POPULAR).filter((x, i, a) => x !== here && a.indexOf(x) === i)
      .map(x => TOOLS.find(t => t[0] === x)).filter(Boolean).slice(0, 3);
    if (!picks.length) return;
    const st = document.createElement('style');
    st.textContent = '.mn-card{position:fixed;right:14px;bottom:14px;z-index:9990;width:min(330px,calc(100vw - 28px));background:#0E2A47;color:#EDEAE0;border:1px solid rgba(111,209,224,.4);border-radius:10px;padding:12px 14px;box-shadow:0 14px 34px rgba(0,0,0,.4);font:14px "IBM Plex Sans",system-ui,sans-serif;animation:mnIn .25s ease-out}' +
      '@keyframes mnIn{from{transform:translateY(16px);opacity:0}}@media (prefers-reduced-motion:reduce){.mn-card{animation:none}}' +
      '.mn-card h2{font:700 15px "Space Grotesk",system-ui,sans-serif;margin:0 26px 8px 0;color:#EDEAE0}.mn-card a{display:flex;gap:10px;align-items:center;padding:7px 8px;border-radius:7px;color:#EDEAE0;text-decoration:none}' +
      '.mn-card a:hover,.mn-card a:focus-visible{background:rgba(111,209,224,.14)}.mn-card a span{font-size:20px;width:26px;text-align:center}.mn-card a b{display:block;font-size:13.5px}.mn-card a small{display:block;font-size:11.5px;color:rgba(237,234,224,.72);line-height:1.3}' +
      '.mn-card .mn-x{position:absolute;right:8px;top:6px;background:none;border:0;color:#EDEAE0;font-size:18px;cursor:pointer;padding:2px 6px}' +
      '.mn-card .mn-more{background:none;border:0;padding:0;font:inherit;color:#6FD1E0;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.mn-card:not(.open) a{display:none}' +
      // Phones: a slim bar along the bottom that opens on tap, so it never covers the tool being used.
      '@media (max-width:640px){.mn-card{left:10px;right:10px;bottom:10px;width:auto;padding:9px 12px;border-radius:9px}.mn-card:not(.open) h2{margin:0 30px 0 0;font-size:14px}.mn-card .mn-x{top:4px}}';
    document.head.appendChild(st);
    const card = document.createElement('aside'); card.className = 'mn-card'; card.setAttribute('aria-label', 'What to try next');
    const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const phone = window.matchMedia && matchMedia('(max-width:640px)').matches;
    card.innerHTML = '<button type="button" class="mn-x" aria-label="Close">×</button><h2>✅ File ready — <button type="button" class="mn-more" aria-expanded="' + !phone + '">what next? ' + (phone ? '▾' : '▴') + '</button></h2>' +
      picks.map(t => '<a href="' + t[0] + '" data-next="' + t[0] + '"><span>' + e(t[1]) + '</span><span style="width:auto;font-size:inherit;text-align:left"><b>' + e(t[2]) + '</b><small>' + e(t[3]) + '</small></span></a>').join('');
    if (!phone) card.classList.add('open');
    const close = () => { card.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = ev => { if (ev.key === 'Escape') close(); };
    const more = card.querySelector('.mn-more');
    more.onclick = () => { const open = card.classList.toggle('open'); more.setAttribute('aria-expanded', open); more.textContent = 'what next? ' + (open ? '▴' : '▾'); clearTimeout(idle); };
    card.querySelector('.mn-x').onclick = close;
    document.addEventListener('keydown', onKey);
    document.body.appendChild(card);
    // A phone gets a short look at the slim bar; opening it or touching it keeps it.
    let idle = setTimeout(close, phone ? 8000 : 25000);
    ['mouseenter', 'pointerdown', 'focusin'].forEach(t => card.addEventListener(t, () => clearTimeout(idle)));
  }
  // Tools save files by clicking a (usually detached) <a download>, so watch both kinds of click.
  // Work files (.miga) and the tour's own sample links don't count as a finished result.
  const isResult = a => a && a.hasAttribute && a.hasAttribute('download') && !/\.miga$/i.test(a.getAttribute('download') || '');
  const later = () => setTimeout(showNext, 900);
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (isResult(this)) later(); return origClick.apply(this, arguments); };
  const origDispatch = HTMLAnchorElement.prototype.dispatchEvent;
  HTMLAnchorElement.prototype.dispatchEvent = function (ev) { if (ev && ev.type === 'click' && isResult(this)) later(); return origDispatch.apply(this, arguments); };
  document.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a[download]'); if (isResult(a) && !a.closest('.tut-box,.tutorial,[data-tut]')) later(); }, true);
  window.MigaPalette.next = showNext;
})();
