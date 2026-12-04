// Все цитаты — из опубликованных документов. Перевод рабочий, оригинал — рядом.
// side: с какой стороны текстовая панель (созвездие — с противоположной).

export const chapters = [
  {
    id: 'voila', year: '1923', yearBig: '1923', title: 'Вот так',
    constellation: 'lyra', side: 'left', kind: 'normal',
    context: 'Гарвард. Ему девятнадцать. Он учится химии, читает по-гречески и по-латыни, пишет стихи и рассказы. Это не дневник и не исповедь. Так он пишет в обычном письме.',
    quotes: [{
      ru: 'Я тружусь и пишу бесчисленные трактаты, заметки, стихи, рассказы и хлам… Я устраиваю вонь в трёх разных лабораториях… подаю чай и учёно беседую с несколькими заблудшими душами, на уик-энд уезжаю, чтобы перегнать дешёвую энергию в смех и изнеможение, читаю по-гречески, попадаю впросак, рыюсь в столе в поисках писем — и хочу умереть. Вот так.',
      en: 'I labour and write innumerable theses, notes, poems, stories and junk… I make stenches in three different labs… I serve tea and talk learnedly to a few lost souls, go off for the weekend to distill low grade energy into laughter and exhaustion, read Greek, commit faux pas, search my desk for letters, and wish I were dead. Voila.'
    }],
    source: 'Из письма, 1923 · Robert Oppenheimer: Letters and Recollections'
  },
  {
    id: 'brother', year: '1929', yearBig: '1929', title: 'Физика и друзья',
    constellation: 'gemini', side: 'right', kind: 'normal',
    context: 'Ему двадцать пять. Кембридж позади — там он едва не сломался и ходил к психиатру на Харли-стрит. Гёттинген позади — там он в двадцать три защитил докторскую у Макса Борна. Осенью он пишет брату Фрэнку.',
    quotes: [{
      ru: 'Не думаю, что было бы ужасно с моей стороны сказать — и это порой правда, — что физика нужна мне больше, чем друзья.',
      en: "I can't think that it would be terrible of me to say — and it is occasionally true — that I need physics more than friends."
    }],
    source: 'Письмо брату Фрэнку, 14 октября 1929'
  },
  {
    id: 'collapse', year: '10 июля 1939', yearBig: '1939', title: 'Сжатие',
    constellation: 'centaurus', side: 'right', kind: 'normal',
    context: 'Беркли, лето 1939 года. Ему тридцать пять. С аспирантом Харландом Снайдером он считает, что станет с достаточно тяжёлой звездой, когда её топливо кончится. Ответ: она сжимается без остановки — и отрезает себя от вселенной. Это первая работа, в которой предсказана чёрная дыра. Статья выйдет 1 сентября — в день, когда начнётся война.',
    formulas: [
      'ds² = −dτ² + R′² / (1 − r²/R₀²) · dr² + R²(τ) · (dθ² + sin²θ · dφ²)',
      'R(τ) = ½ R₀ (1 + cos η),   τ = ½ (R₀ / c) · (η + sin η)',
      'r₀ = 2GM / c²'
    ],
    quotes: [
      { ru: '…звезда таким образом стремится закрыться от всякой связи с далёким наблюдателем; остаётся только её гравитационное поле.', en: 'The star thus tends to close itself off from any communication with a distant observer; only its gravitational field persists.' },
      { ru: '…хотя с точки зрения далёкого наблюдателя на это асимптотическое обособление уходит бесконечное время, для наблюдателя, движущегося вместе с веществом звезды, это время конечно — и может быть совсем коротким.', en: '…although it takes, from the point of view of a distant observer, an infinite time for this asymptotic isolation to be established, for an observer comoving with this stellar matter this time is finite and may be quite short.' }
    ],
    source: 'J. R. Oppenheimer, H. Snyder. On Continued Gravitational Contraction · Physical Review 56, 455 · получена 10 июля 1939'
  },
  {
    id: 'sweet', year: '1943', yearBig: '1943', title: 'Технически сладкое',
    constellation: 'orion', side: 'left', kind: 'normal',
    context: 'Лос-Аламос. Меса на семи тысячах футов над уровнем моря, школа, которой нет на картах, колючая проволока. Ему тридцать девять. Он собирает бомбу — и делает это блестяще. Через одиннадцать лет на закрытом слушании его спросят, почему он согласился. Он ответит так:',
    quotes: [{
      ru: 'Когда видишь что-то технически сладкое, ты идёшь и делаешь это, а спорить о том, что с этим делать, начинаешь только после технического успеха. Так было и с атомной бомбой.',
      en: 'When you see something that is technically sweet, you go ahead and do it and you argue about what to do about it only after you have had your technical success. That is the way it was with the atomic bomb.'
    }],
    source: 'Стенограмма слушания AEC, 1954'
  },
  {
    id: 'trinity', year: 'июль 1945', yearBig: '1945', title: 'Тринити',
    constellation: 'scorpius', side: 'left', kind: 'normal',
    context: 'Ночь на 16 июля 1945 года. Пустыня Хорнада-дель-Муэрто. Стальная башня в тридцать метров, наверху — «Устройство». Над месой идёт гроза, пуск переносят с четырёх утра на половину шестого. Название испытанию он взял из сонета Джона Донна. Стихи Донна ему открыла Джин Татлок — полтора года назад её не стало.',
    quotes: [
      {
        ru: 'Сломай сердце моё, Троица; ты, / покуда лишь стучишь, дышишь, сияешь, хочешь починить, — / чтоб я восстал и встал, повергни меня, склони / силу свою: разбей, сдуй, сожги — и сделай новым.',
        en: "Batter my heart, three-person'd God; for You / As yet but knock, breathe, shine, and seek to mend; / That I may rise, and stand, o'erthrow me, and bend / Your force to break, blow, burn, and make me new."
      },
      {
        ru: 'Почему я выбрал это название — неясно; но я знаю, какие мысли были у меня в голове. Есть у Джона Донна сонет, написанный незадолго до смерти, — я его знаю и люблю…',
        en: "Why I chose the name is not clear, but I know what thoughts were in my mind. There is a poem of John Donne, written just before his death, which I know and love…"
      }
    ],
    source: 'Письмо генералу Гровсу, 1962 · Джон Донн, Святой сонет XIV'
  },
  {
    id: 'flash', year: '16 июля 1945', yearBig: '5:29', title: 'Вспышка',
    constellation: null, side: 'center', kind: 'flash',
    context: '5:29:45. Башни больше нет. Песок под ней спёкся в зелёное стекло — потом его назовут тринититом. Ударная волна доходит до базового лагеря через сорок секунд. Около двадцати килотонн. Роберт Бейнбридж, руководитель испытания, говорит ему: «Теперь мы все сукины дети». Брат Фрэнк, стоявший рядом, потом вспоминал два слова, которые произнёс Роберт: «Сработало!»',
    quotes: [
      { ru: 'Если бы сияние тысячи солнц разом вспыхнуло в небе, оно было бы подобно сиянию Великого…', en: 'If the radiance of a thousand suns were to burst at once into the sky, that would be like the splendor of the mighty one…' },
      { ru: 'Теперь я — смерть, разрушитель миров.', en: 'Now I am become Death, the destroyer of worlds.' }
    ],
    source: 'Бхагавадгита, XI.12 и XI.32 — строки, которые он вспомнил в ту ночь'
  },
  {
    id: 'myers', year: '15 октября 1945', yearBig: '1945', title: 'Благодарность',
    constellation: 'corvus', side: 'left', kind: 'normal',
    context: 'Лос-Аламос, 15 октября 1945 года. Меса пустеет: учёные разъезжаются по университетам. Директор подписывает письма военнослужащим — благодарит за службу. Через два месяца и девять дней после Хиросимы. Вот одно из таких писем — рядовому Джорджу Майерсу. Оригинал, с его подписью, сохранила семья адресата.',
    doc: { head: ['P. O. BOX 1663', 'SANTA FE, NEW MEXICO', 'October 15, 1945'], to: 'Private George Myers', salut: 'Dear Mr. Myers:', sign: ['Very truly yours,', 'J. ROBERT OPPENHEIMER – Director'] },
    quotes: [{ ru: 'Поразительный успех этого проекта стал возможен только благодаря работе и жертвам военнослужащих, приписанных к проекту. Вы заслуживаете особой признательности за тяжёлый и самоотверженный труд в связи с полевым испытанием в полном масштабе.', en: 'The striking success of this project was made possible only by the work and the sacrifices of the Military Personnel assigned to the project. You are to be especially commended for arduous and devoted work in connection with the full scale field test.' }],
    source: 'Письмо рядовому Джорджу Майерсу, 15 октября 1945 · машинопись, подпись Оппенгеймера'
  },
  {
    id: 'blood', year: '25 октября 1945', yearBig: '1945', title: 'Кровь на руках',
    constellation: 'ursa', side: 'right', kind: 'normal',
    context: 'Овальный кабинет. Через два с половиной месяца после Хиросимы президент принимает «отца атомной бомбы». Разговор занимает несколько минут. В дневнике Трумэн напишет, что кровь на руках у них обоих и что беспокоиться об этом будет он, Трумэн. Позже он назовёт Оппенгеймера «учёным-плаксой» и велит больше его не пускать.',
    quotes: [{
      ru: 'Господин президент, мне кажется, у меня на руках кровь.',
      en: 'Mr. President, I feel I have blood on my hands.'
    }],
    source: 'Встреча с Гарри Трумэном, 25 октября 1945 · дневник Трумэна'
  },
  {
    id: 'liverpool', year: '2 ноября 1945', yearBig: '1945', title: 'Ливерпуль и Лос-Аламос',
    constellation: 'cassiopeia', side: 'left', kind: 'normal',
    context: 'Лос-Аламос пустеет: учёные разъезжаются по университетам. Он прощается с теми, кто остался, — и говорит не о победе, а о том, что будет дальше.',
    quotes: [{
      ru: 'Если атомные бомбы пополнят арсеналы воюющего мира — или арсеналы наций, готовящихся к войне, — настанет день, когда человечество проклянёт имена Ливерпуля и Лос-Аламоса.',
      en: 'If atomic bombs are to be added as new weapons to the arsenals of a warring world, or to the arsenals of the nations preparing for war, then the time will come when mankind will curse the names of Liverpool and Los Alamos.'
    }],
    source: 'Прощальная речь в Лос-Аламосе, 2 ноября 1945'
  },
  {
    id: 'sin', year: '1947', yearBig: '1947', title: 'Грех',
    constellation: 'cygnus', side: 'right', kind: 'normal',
    context: 'Массачусетский технологический институт, конец 1947 года. Лекция «Физика в современном мире». Ему сорок три. Он — самый известный физик Америки, только что стал директором Института перспективных исследований в Принстоне, возглавляет Консультативный комитет Комиссии по атомной энергии. И не может перестать говорить о том, что было сделано.',
    quotes: [{
      ru: 'В каком-то грубом смысле — том, которого не могут до конца стереть ни вульгарность, ни юмор, ни преувеличение, — физики познали грех.',
      en: 'In some sort of crude sense which no vulgarity, no humor, no overstatement can quite extinguish, the physicists have known sin.'
    }],
    source: 'Лекция «Физика в современном мире», MIT, 1947'
  },
  {
    id: 'evil', year: '30 октября 1949', yearBig: '1949', title: 'Зло при любом свете',
    constellation: 'draco', side: 'left', kind: 'normal',
    context: 'Через два месяца после первого советского взрыва он подписывает доклад Генерального консультативного комитета: водородную бомбу строить не надо. Комитет един — двое добавляют более жёсткую приписку. Через три месяца Трумэн объявит о программе сверхбомбы. Через четыре с половиной года этот доклад зачтут ему как нелояльность.',
    quotes: [{
      ru: 'Тот факт, что у разрушительной силы этого оружия нет предела, делает само его существование — и само знание о его конструкции — опасностью для человечества в целом. Это зло — при любом свете.',
      en: 'The fact that no limits exist to the destructiveness of this weapon makes its very existence, and the knowledge of its construction, a danger to humanity as a whole. It is necessarily an evil thing considered in any light.'
    }],
    source: 'Доклад Генерального консультативного комитета AEC, 30 октября 1949'
  },
  {
    id: 'hearing', year: 'апрель — май 1954', yearBig: '1954', title: 'Комната 2022',
    constellation: 'taurus', side: 'right', kind: 'normal',
    context: 'Вашингтон, временное здание T-3, комната 2022. Четыре недели за закрытой дверью. Вопрос формулируют осторожно — «лояльность». Прокурор зачитывает расшифровки прослушанных телефонных разговоров; бывшие коллеги говорят друг за другом. Через месяц комиссия четырьмя голосами против одного лишит его допуска. Ему пятьдесят.',
    quotes: [
      { who: 'Эдвард Теллер', ru: 'Я чувствовал бы себя в большей безопасности, если бы общественные дела находились в других руках.', en: 'I would feel personally more secure if public matters would rest in other hands.' },
      { who: 'Исидор Раби', ru: 'У нас есть атомная бомба, целая серия их. Чего ещё вы хотите — русалок?', en: 'We have an A-bomb and a whole series of it… what more do you want, mermaids?' }
    ],
    source: 'Стенограмма слушания по делу Дж. Роберта Оппенгеймера, 1954'
  },
  {
    id: 'fermi', year: '2 декабря 1963', yearBig: '1963', title: 'Милосердие и мужество',
    constellation: 'pegasus', side: 'left', kind: 'normal',
    context: 'Белый дом. Джонсон вручает ему Премию Энрико Ферми — через девять лет после слушания. Награду утвердил Кеннеди, за две недели до Далласа. Ему пятьдесят девять. Он знает, что это — извинение, которого никто не произнёс вслух.',
    quotes: [
      {
        ru: 'Господин президент, мне думается, можно предположить, что для того, чтобы сегодня вручить мне эту награду, понадобились некоторое милосердие и некоторое мужество.',
        en: 'I think it is just possible, Mr. President, that it has taken some charity and some courage for you to make this award today.'
      },
      {
        who: 'Из письма брату Фрэнку, 12 марта 1932',
        ru: '…всё, что требует дисциплины — учение, наш долг перед людьми и обществом, война, личные невзгоды и даже нужда в насущном, — следует встречать глубокой благодарностью, ибо только через них достигаем мы хотя бы малого отрешения; и только так можем мы познать покой.',
        en: '…all things which evoke discipline: study, and our duties to men and to the commonwealth, war, and personal hardship, and even the need for subsistence, ought to be greeted by us with profound gratitude, for only through them can we attain to the least detachment; and only so can we know peace.'
      }
    ],
    source: 'Речь при вручении Премии Энрико Ферми, 2 декабря 1963'
  },
  {
    id: 'silence', year: '1965', yearBig: '1967', title: 'Тишина',
    constellation: null, side: 'center', kind: 'epilogue',
    context: 'Принстон, 1965 год. Двадцать лет спустя. Телекамера. Его просят вспомнить ту ночь.',
    quotes: [{
      ru: 'Мы знали, что мир уже не будет прежним. Немногие смеялись, немногие плакали. Большинство молчало.',
      en: 'We knew the world would not be the same. A few people laughed, a few people cried. Most people were silent.'
    }],
    after: 'Роберт Оппенгеймер умер во сне 18 февраля 1967 года у себя дома в Принстоне. Ему было шестьдесят два.',
    source: 'Интервью NBC, 1965'
  }
];

export const sourcesNote = 'Все цитаты — из опубликованных документов: писем (Robert Oppenheimer: Letters and Recollections, ред. Элис Кимболл Смит и Чарльза Вайнера), речей, стенограмм слушания AEC 1954 года, интервью NBC 1965 года, статьи Оппенгеймера и Снайдера в Physical Review (1939) и письма рядовому Джорджу Майерсу (15 октября 1945, по фотографии оригинала). Перевод на русский — рабочий; оригинал приведён под цитатой. Факты в комментариях — по биографии Кэя Бёрда и Мартина Шервина «Американский Прометей» и открытым стенограммам. 3D-модель человека во вступлении — «человек мужчина», автор misha1234212 (ww3.art), Sketchfab, лицензия CC BY 4.0 (доработана: скелет кистей, текстуры). Чёрная дыра: «Black Hole», автор NestaEric, Sketchfab, лицензия CC BY 4.0 — текстура диска и планета из модели; сами дуги над тенью досчитываются трассировкой лучей. Звук чёрной дыры после «Вспышки» — сонификация NASA/Chandra: чёрная дыра в центре скопления Персей (NASA/CXC/SAO/K. Arcand, SYSTEM Sounds: M. Russo, A. Santaguida) и сэмплы из подборки автора проекта.';
