"""Sprache einer Nachricht lokal erkennen und feste Texte in dieser Sprache liefern."""
from __future__ import annotations

import re

# Haeufige kurze Woerter genuegen fuer Support-Nachrichten und brauchen kein Modell.
WORDS = {
    "de": "ich nicht und der die das ist wie kann mein meine bei auf für mit ein eine einen geht funktioniert bitte hallo danke warum wo was habe hab mir noch immer verstehe kanal rolle kein keine wird werden auch aber wenn dass zum zur im den dem hilfe jemand servus moin nein ja gibt nich nicht mehr antwortet net nix gehts krieg kriege bekomme sehe sieht macht mache einstellen einrichten aktivieren aktiviere ausschalten schon alle uns wir ihr von zu so da hier",
    "en": "i the and is are how can my to not it you do does please hello thanks why where what have with for on of this that still understand channel role no yes there when enable set up doesn't don't can't help need want bot isn't would should",
    "fr": "je ne pas le la les est comment mon ma une des pour avec dans bonjour merci pourquoi où que qui salon rôle marche fonctionne puis encore comprends s'il vous plaît j'ai sur c'est ça aide",
    "es": "yo no el la los las es pongo activar cómo como puedo mi una para con en hola gracias por qué dónde que canal rol funciona todavía entiendo tengo ayuda quiero del está pero",
    "it": "non il lo la gli è come posso mio mia una per con ciao grazie perché dove che canale ruolo funziona ancora capisco ho aiuto voglio della sono ma questo",
    "pt": "eu não o os as é como posso meu minha uma para com em olá obrigado porque onde que canal cargo funciona ainda entendo tenho ajuda quero está mas você isso",
    "nl": "ik niet het de een is hoe kan mijn met voor op hallo bedankt waarom waar wat heb kanaal rol werkt nog begrijp snap hulp wil deze maar geen zijn",
    "pl": "nie jest jak mogę mój moja na do z się cześć dzięki dlaczego gdzie co mam kanał rola działa nadal rozumiem pomoc chcę to ale czy proszę",
    "tr": "ben değil bir ve bu nasıl benim için ile merhaba teşekkürler neden nerede ne var kanal rol çalışmıyor hala anlamıyorum yardım istiyorum ama mı mi yok lütfen",
}
WORDS = {code: frozenset(value.split()) for code, value in WORDS.items()}
SCRIPTS = (("ru", r"[а-яё]"), ("ar", r"[\u0600-\u06ff]"), ("el", r"[α-ω]"), ("ja", r"[\u3040-\u30ff]"), ("ko", r"[\uac00-\ud7af]"), ("zh", r"[\u4e00-\u9fff]"), ("hi", r"[\u0900-\u097f]"))
MARKS = (("de", "äöüß"), ("pl", "łąęśżźń"), ("tr", "ğışİ"), ("es", "ñ¿¡"), ("pt", "ãõ"), ("fr", "êèçàœ"))
NAMES = {"de": "German", "en": "English", "fr": "French", "es": "Spanish", "it": "Italian", "pt": "Portuguese", "nl": "Dutch", "pl": "Polish",
         "tr": "Turkish", "ru": "Russian", "ar": "Arabic", "el": "Greek", "ja": "Japanese", "ko": "Korean", "zh": "Chinese", "hi": "Hindi"}
GREETINGS = {"moin": "de", "servus": "de", "hallo": "de", "hallöchen": "de", "danke": "de", "hello": "en", "hey there": "en", "thanks": "en", "thank you": "en", "bonjour": "fr",
             "salut": "fr", "merci": "fr", "hola": "es", "gracias": "es", "ciao": "it", "grazie": "it", "olá": "pt", "obrigado": "pt", "cześć": "pl", "dzięki": "pl", "merhaba": "tr", "selam": "tr", "teşekkürler": "tr", "привет": "ru", "спасибо": "ru"}


def detect(text: str, previous: str = "", *, sticky: bool = True) -> str:
    """Sprachcode der Nachricht; zu kurze Nachrichten behalten die bisherige Sprache.

    Vor der ersten Antwort ist `previous` nur die Serversprache. Mit sticky=False
    genuegt dann schon ein eindeutiges Wort."""
    clean = re.sub(r"```.*?```|`[^`]*`|https?://\S+|<[@#:&a-z][^>]*>|[/>!][\w-]+", " ", str(text or ""), flags=re.S).casefold()
    letters = re.findall(r"[^\W\d_]", clean)
    for code, pattern in SCRIPTS:
        if letters and len(re.findall(pattern, clean)) / len(letters) > 0.3:
            return "ja" if code == "zh" and re.search(r"[\u3040-\u30ff]", clean) else code
    tokens = re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?", clean)
    scores = {code: sum(token in words for token in tokens) for code, words in WORDS.items()}
    for code, marks in MARKS:
        scores[code] += min(3, sum(clean.count(mark) for mark in marks)) * 0.75
    for phrase, code in GREETINGS.items():
        if re.search(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", clean):
            scores[code] = scores.get(code, 0) + 1.2
    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    best, score = ranked[0]
    runner = ranked[1][1]
    if sticky and previous and best != previous and (score < 1.7 or score - scores.get(previous, 0) < 1):
        return previous
    if score <= 0 or score == runner:
        return previous or "en"
    return best


# Reihenfolge: greet, thanks, off_topic, human, escalated, resolved_ask, closed_soon,
# outage, btn_solved, btn_more, btn_team, btn_server, rate, privacy, working, no_pending
KEYS = ("greet", "thanks", "off_topic", "human", "escalated", "ask", "closing", "outage", "solved", "more", "team", "server", "rate", "privacy", "title", "footer", "done", "staff_close", "reopened", "rated", "limit")
COPY = {
    "de": ("Hey! Wie kann ich dir bei CloudTIX helfen?", "Gern! Brauchst du noch etwas anderes?", "Dabei kann ich dir leider nicht helfen. Ich bin für Fragen rund um CloudTIX und Discord zuständig. Hast du dazu eine Frage?",
           "Alles klar, ich gebe dein Ticket an das Team weiter.", "Das Team ist informiert und meldet sich hier. Du kannst inzwischen weitere Details oder Screenshots schicken.", "Ist damit alles geklärt?",
           "Hier war es eine Weile ruhig. Ohne neue Nachricht wird das Ticket {time} geschlossen.", "Ich kann gerade nicht zuverlässig antworten. Das Team ist informiert und hilft dir hier weiter.", "Ja, gelöst", "Nein, weiter", "Team rufen", "Server auswählen",
           "Wie hilfreich war das?", "Für schnelle Hilfe sieht das Support-Team deine Kontodaten, deine Server mit CloudTIX und deren technischen Zustand. Bilder und Texte aus dem Ticket liest eine KI (Groq). [Datenschutz](https://cloudtix.vercel.app/privacy)",
           "CloudTIX Support", "KI-Antwort. Sie kann Fehler machen.", "Freut mich! Das Ticket wird {time} geschlossen.", "Freut mich! Das Team schließt das Ticket gleich.", "Kein Problem, ich bin noch da. Was klappt noch nicht?", "Danke für deine Bewertung!",
           "Hier sind schon viele Nachrichten zusammengekommen. Ich gebe dein Ticket an das Team weiter, damit du nicht im Kreis läufst."),
    "en": ("Hey! How can I help you with CloudTIX?", "You're welcome! Do you need anything else?", "I can't help with that, sorry. I'm here for questions about CloudTIX and Discord. Do you have one?",
           "Got it, I'm passing your ticket to the team.", "The team has been notified and will reply here. Feel free to send more details or screenshots in the meantime.", "Is everything sorted now?",
           "It has been quiet here for a while. Without a new message, this ticket closes {time}.", "I can't answer reliably right now. The team has been notified and will help you here.", "Yes, solved", "No, continue", "Call the team", "Choose server",
           "How helpful was this?", "To help you quickly, the support team can see your account details, your servers with CloudTIX and their technical state. An AI (Groq) reads text and images from this ticket. [Privacy](https://cloudtix.vercel.app/privacy)",
           "CloudTIX Support", "AI answer. It can make mistakes.", "Great! This ticket closes {time}.", "Great! The team will close this ticket shortly.", "No problem, I'm still here. What isn't working yet?", "Thanks for your rating!",
           "This conversation has become quite long. I'm passing your ticket to the team so you don't go around in circles."),
    "fr": ("Salut ! Comment puis-je t'aider avec CloudTIX ?", "Avec plaisir ! As-tu besoin d'autre chose ?", "Je ne peux pas t'aider sur ce sujet. Je m'occupe des questions sur CloudTIX et Discord. En as-tu une ?",
           "Compris, je transmets ton ticket à l'équipe.", "L'équipe est prévenue et te répondra ici. Tu peux envoyer d'autres détails ou captures d'écran.", "Est-ce que tout est réglé ?",
           "C'est calme ici depuis un moment. Sans nouveau message, ce ticket sera fermé {time}.", "Je ne peux pas répondre de façon fiable pour le moment. L'équipe est prévenue et va t'aider ici.", "Oui, réglé", "Non, continuer", "Appeler l'équipe", "Choisir le serveur",
           "Était-ce utile ?", "Pour t'aider vite, l'équipe voit les données de ton compte, tes serveurs avec CloudTIX et leur état technique. Une IA (Groq) lit les textes et images de ce ticket. [Confidentialité](https://cloudtix.vercel.app/privacy)",
           "Support CloudTIX", "Réponse de l'IA. Elle peut se tromper.", "Super ! Le ticket sera fermé {time}.", "Super ! L'équipe va fermer le ticket.", "Pas de souci, je suis là. Qu'est-ce qui ne marche pas encore ?", "Merci pour ton avis !",
           "La conversation est devenue longue. Je transmets ton ticket à l'équipe."),
    "es": ("¡Hola! ¿Cómo puedo ayudarte con CloudTIX?", "¡De nada! ¿Necesitas algo más?", "No puedo ayudarte con eso. Me ocupo de preguntas sobre CloudTIX y Discord. ¿Tienes alguna?",
           "Entendido, paso tu ticket al equipo.", "El equipo está avisado y te responderá aquí. Mientras tanto puedes enviar más detalles o capturas.", "¿Está todo resuelto?",
           "Hace un rato que no hay mensajes. Sin un mensaje nuevo, el ticket se cerrará {time}.", "Ahora mismo no puedo responder de forma fiable. El equipo está avisado y te ayudará aquí.", "Sí, resuelto", "No, seguir", "Llamar al equipo", "Elegir servidor",
           "¿Te ha sido útil?", "Para ayudarte rápido, el equipo ve los datos de tu cuenta, tus servidores con CloudTIX y su estado técnico. Una IA (Groq) lee los textos e imágenes de este ticket. [Privacidad](https://cloudtix.vercel.app/privacy)",
           "Soporte de CloudTIX", "Respuesta de IA. Puede equivocarse.", "¡Genial! El ticket se cerrará {time}.", "¡Genial! El equipo cerrará el ticket en breve.", "Sin problema, sigo aquí. ¿Qué no funciona todavía?", "¡Gracias por tu valoración!",
           "La conversación ya es larga. Paso tu ticket al equipo."),
    "it": ("Ciao! Come posso aiutarti con CloudTIX?", "Prego! Ti serve altro?", "Non posso aiutarti su questo. Mi occupo di domande su CloudTIX e Discord. Ne hai una?",
           "Capito, passo il tuo ticket al team.", "Il team è stato avvisato e ti risponderà qui. Nel frattempo puoi inviare altri dettagli o screenshot.", "È tutto risolto?",
           "Qui è tutto tranquillo da un po'. Senza un nuovo messaggio il ticket verrà chiuso {time}.", "Al momento non riesco a rispondere in modo affidabile. Il team è stato avvisato e ti aiuterà qui.", "Sì, risolto", "No, continua", "Chiama il team", "Scegli server",
           "È stato utile?", "Per aiutarti in fretta, il team vede i dati del tuo account, i tuoi server con CloudTIX e il loro stato tecnico. Un'IA (Groq) legge testi e immagini di questo ticket. [Privacy](https://cloudtix.vercel.app/privacy)",
           "Supporto CloudTIX", "Risposta dell'IA. Può sbagliare.", "Ottimo! Il ticket verrà chiuso {time}.", "Ottimo! Il team chiuderà il ticket a breve.", "Nessun problema, sono ancora qui. Cosa non funziona?", "Grazie per la valutazione!",
           "La conversazione è diventata lunga. Passo il tuo ticket al team."),
    "pt": ("Olá! Como posso ajudar-te com o CloudTIX?", "De nada! Precisas de mais alguma coisa?", "Não posso ajudar com isso. Trato de perguntas sobre CloudTIX e Discord. Tens alguma?",
           "Certo, vou passar o teu ticket à equipa.", "A equipa foi avisada e responde aqui. Entretanto podes enviar mais detalhes ou capturas de ecrã.", "Está tudo resolvido?",
           "Está tudo calmo há algum tempo. Sem nova mensagem, o ticket será fechado {time}.", "Neste momento não consigo responder com fiabilidade. A equipa foi avisada e vai ajudar-te aqui.", "Sim, resolvido", "Não, continuar", "Chamar a equipa", "Escolher servidor",
           "Foi útil?", "Para ajudar depressa, a equipa vê os dados da tua conta, os teus servidores com CloudTIX e o estado técnico deles. Uma IA (Groq) lê textos e imagens deste ticket. [Privacidade](https://cloudtix.vercel.app/privacy)",
           "Suporte CloudTIX", "Resposta de IA. Pode conter erros.", "Ótimo! O ticket será fechado {time}.", "Ótimo! A equipa fecha o ticket em breve.", "Sem problema, continuo aqui. O que ainda não funciona?", "Obrigado pela avaliação!",
           "A conversa ficou longa. Vou passar o teu ticket à equipa."),
    "nl": ("Hoi! Hoe kan ik je helpen met CloudTIX?", "Graag gedaan! Heb je nog iets nodig?", "Daar kan ik je niet mee helpen. Ik ben er voor vragen over CloudTIX en Discord. Heb je er een?",
           "Begrepen, ik geef je ticket door aan het team.", "Het team is op de hoogte en reageert hier. Je kunt ondertussen meer details of screenshots sturen.", "Is alles opgelost?",
           "Het is hier al een tijdje stil. Zonder nieuw bericht wordt het ticket {time} gesloten.", "Ik kan nu niet betrouwbaar antwoorden. Het team is op de hoogte en helpt je hier verder.", "Ja, opgelost", "Nee, verder", "Team roepen", "Server kiezen",
           "Hoe nuttig was dit?", "Om je snel te helpen ziet het team je accountgegevens, je servers met CloudTIX en hun technische staat. Een AI (Groq) leest tekst en afbeeldingen uit dit ticket. [Privacy](https://cloudtix.vercel.app/privacy)",
           "CloudTIX Support", "AI-antwoord. Het kan fouten bevatten.", "Fijn! Het ticket wordt {time} gesloten.", "Fijn! Het team sluit het ticket zo.", "Geen probleem, ik ben er nog. Wat werkt nog niet?", "Bedankt voor je beoordeling!",
           "Dit gesprek is lang geworden. Ik geef je ticket door aan het team."),
    "pl": ("Cześć! Jak mogę ci pomóc z CloudTIX?", "Nie ma za co! Potrzebujesz czegoś jeszcze?", "W tym nie mogę pomóc. Zajmuję się pytaniami o CloudTIX i Discorda. Masz takie?",
           "Jasne, przekazuję zgłoszenie zespołowi.", "Zespół został powiadomiony i odpowie tutaj. W międzyczasie możesz wysłać więcej szczegółów lub zrzuty ekranu.", "Czy wszystko jest już rozwiązane?",
           "Od jakiegoś czasu jest tu cicho. Bez nowej wiadomości zgłoszenie zostanie zamknięte {time}.", "Nie mogę teraz odpowiedzieć w pewny sposób. Zespół został powiadomiony i pomoże ci tutaj.", "Tak, rozwiązane", "Nie, dalej", "Wezwij zespół", "Wybierz serwer",
           "Czy to pomogło?", "Aby szybko pomóc, zespół widzi dane twojego konta, twoje serwery z CloudTIX i ich stan techniczny. Teksty i obrazy z tego zgłoszenia czyta AI (Groq). [Prywatność](https://cloudtix.vercel.app/privacy)",
           "Wsparcie CloudTIX", "Odpowiedź AI. Może zawierać błędy.", "Świetnie! Zgłoszenie zostanie zamknięte {time}.", "Świetnie! Zespół wkrótce zamknie zgłoszenie.", "Nie ma problemu, nadal tu jestem. Co jeszcze nie działa?", "Dzięki za ocenę!",
           "Rozmowa zrobiła się długa. Przekazuję zgłoszenie zespołowi."),
    "tr": ("Merhaba! CloudTIX konusunda nasıl yardımcı olabilirim?", "Rica ederim! Başka bir şeye ihtiyacın var mı?", "Bu konuda yardımcı olamam. CloudTIX ve Discord sorularıyla ilgileniyorum. Böyle bir sorun var mı?",
           "Anladım, talebini ekibe iletiyorum.", "Ekip bilgilendirildi ve burada yanıt verecek. Bu arada daha fazla ayrıntı veya ekran görüntüsü gönderebilirsin.", "Her şey çözüldü mü?",
           "Bir süredir mesaj yok. Yeni mesaj gelmezse talep {time} kapatılacak.", "Şu anda güvenilir yanıt veremiyorum. Ekip bilgilendirildi ve burada yardımcı olacak.", "Evet, çözüldü", "Hayır, devam", "Ekibi çağır", "Sunucu seç",
           "Ne kadar yardımcı oldu?", "Hızlı yardım için ekip hesap bilgilerini, CloudTIX olan sunucularını ve teknik durumlarını görür. Bu talepteki metin ve görselleri bir yapay zekâ (Groq) okur. [Gizlilik](https://cloudtix.vercel.app/privacy)",
           "CloudTIX Destek", "Yapay zekâ yanıtı. Hata yapabilir.", "Harika! Talep {time} kapatılacak.", "Harika! Ekip talebi birazdan kapatacak.", "Sorun değil, buradayım. Hâlâ ne çalışmıyor?", "Değerlendirmen için teşekkürler!",
           "Konuşma uzadı. Talebini ekibe iletiyorum."),
    "ru": ("Привет! Чем помочь с CloudTIX?", "Пожалуйста! Нужно что-то ещё?", "С этим я не могу помочь. Я отвечаю на вопросы о CloudTIX и Discord. Есть такой вопрос?",
           "Понятно, передаю тикет команде.", "Команда уведомлена и ответит здесь. Пока можешь прислать подробности или скриншоты.", "Всё решено?",
           "Здесь уже давно тихо. Без нового сообщения тикет закроется {time}.", "Сейчас я не могу надёжно ответить. Команда уведомлена и поможет здесь.", "Да, решено", "Нет, дальше", "Позвать команду", "Выбрать сервер",
           "Насколько это помогло?", "Чтобы быстро помочь, команда видит данные твоего аккаунта, твои серверы с CloudTIX и их техническое состояние. Тексты и изображения из тикета читает ИИ (Groq). [Конфиденциальность](https://cloudtix.vercel.app/privacy)",
           "Поддержка CloudTIX", "Ответ ИИ. Возможны ошибки.", "Отлично! Тикет закроется {time}.", "Отлично! Команда скоро закроет тикет.", "Не проблема, я здесь. Что ещё не работает?", "Спасибо за оценку!",
           "Разговор стал длинным. Передаю тикет команде."),
}
COPY = {code: dict(zip(KEYS, values, strict=True)) for code, values in COPY.items()}
# Antworten auf eine Erwaehnung: keine gesicherte Antwort, gerade nicht erreichbar.
MENTIONED = {
    "de": ("Dazu habe ich keine gesicherte Information. Beschreib die Frage etwas genauer oder nenn mir den Bereich.", "Ich kann gerade nicht antworten. Erwähne mich bitte später noch einmal."),
    "en": ("I don't have reliable information on that. Describe it in more detail or name the area.", "I can't answer right now. Please mention me again later."),
    "fr": ("Je n'ai pas d'information fiable à ce sujet. Précise la question ou indique la section.", "Je ne peux pas répondre pour le moment. Mentionne-moi à nouveau plus tard."),
    "es": ("No tengo información fiable sobre eso. Describe la pregunta con más detalle o dime la sección.", "Ahora mismo no puedo responder. Vuelve a mencionarme más tarde."),
    "it": ("Non ho informazioni affidabili su questo. Descrivi meglio la domanda o indica la sezione.", "Al momento non posso rispondere. Menzionami di nuovo più tardi."),
    "pt": ("Não tenho informação fiável sobre isso. Descreve melhor a pergunta ou indica a secção.", "Não consigo responder agora. Menciona-me novamente mais tarde."),
    "nl": ("Daar heb ik geen betrouwbare informatie over. Beschrijf de vraag preciezer of noem het onderdeel.", "Ik kan nu niet antwoorden. Vermeld me later nog eens."),
    "pl": ("Nie mam na ten temat pewnych informacji. Opisz pytanie dokładniej lub podaj sekcję.", "Nie mogę teraz odpowiedzieć. Wspomnij mnie ponownie później."),
    "tr": ("Bu konuda güvenilir bilgim yok. Soruyu daha ayrıntılı anlat veya bölümü belirt.", "Şu anda yanıt veremiyorum. Lütfen daha sonra beni tekrar etiketle."),
    "ru": ("У меня нет надёжной информации об этом. Опиши вопрос подробнее или назови раздел.", "Сейчас я не могу ответить. Упомяни меня ещё раз позже."),
}
for _code, _values in MENTIONED.items():
    COPY[_code].update(zip(("unsure", "later"), _values, strict=True))
KEYS += ("unsure", "later")


def say(code: str, key: str, **values) -> str:
    """Fester Text in der Sprache des Nutzers, sonst Englisch."""
    text = COPY.get(code, COPY["en"])[key]
    return text.format(**values) if values else text


def name(code: str) -> str:
    return NAMES.get(code, "the user's language")
