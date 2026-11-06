"""Bounded prose, language selection and fixed conversational styles."""
from functools import lru_cache
import re


PERSONALITIES = {
    'neutral': 'Calm, natural and factual; no unnecessary small talk.',
    'friendly': 'Warm and encouraging, without flattery or excessive enthusiasm.',
    'casual': 'Relaxed, direct everyday conversation; avoid forced slang.',
    'bavarian': 'In German, use a light, readable Bavarian dialect (e.g. servus, a bisserl).',
    'austrian': 'In German, use light, readable Austrian phrasing (e.g. servus, passt).',
    'swiss': 'In German, use light, readable Swiss German phrasing (e.g. grüezi, merci).',
    'berlin': 'In German, use a light, friendly Berlin dialect (e.g. jut, wat), never insults.',
    'custom': '',
}
LANGUAGES = {'de':'German','en':'English','fr':'French','es':'Spanish','it':'Italian',
    'pt':'Portuguese','nl':'Dutch','pl':'Polish','tr':'Turkish','ru':'Russian',
    'uk':'Ukrainian','ar':'Arabic','ja':'Japanese','ko':'Korean','zh-cn':'Simplified Chinese',
    'zh-tw':'Traditional Chinese','da':'Danish','sv':'Swedish','no':'Norwegian',
    'fi':'Finnish','cs':'Czech','el':'Greek','ro':'Romanian','hu':'Hungarian',
    'id':'Indonesian','hi':'Hindi','bg':'Bulgarian','vi':'Vietnamese','th':'Thai',
    'he':'Hebrew','fa':'Persian','sk':'Slovak','hr':'Croatian','ca':'Catalan'}
GREETINGS = {'hello':'en','hi':'en','hey':'en','thanks':'en','thank you':'en',
    'hallo':'de','servus':'de','grüß gott':'de','moin':'de','danke':'de',
    'bonjour':'fr','merci':'fr','hola':'es','gracias':'es','ciao':'it','grazie':'it',
    'olá':'pt','obrigado':'pt','merhaba':'tr','привет':'ru','こんにちは':'ja','你好':'zh-cn'}
LANGUAGE_CUES = {
    'en':set('what where when which please hello thanks thank today yesterday tomorrow how did does would could should your were have with about'.split()),
    'de':set('was wer wie wo wann warum welche welches bitte danke heute gestern morgen ich mich habe bin bist du kannst mein meine'.split()),
    'fr':set('bonjour merci comment pourquoi quel quelle hier demain peux vous votre suis'.split()),
    'es':set('hola gracias qué cómo cuándo hice hoy ayer puedes estoy quiero'.split()),
}


@lru_cache(maxsize=1)
def _detector_factory():
    # Already a bot dependency. Own seeded factory: never change global detection.
    from langdetect import DetectorFactory
    from langdetect.detector_factory import PROFILES_DIRECTORY
    factory = DetectorFactory()
    factory.seed = 0
    factory.load_profile(PROFILES_DIRECTORY)
    return factory


def detect_language(text):
    text = re.sub(r'https?://\S+|<@!?\d+>', '', text).strip()
    greeting = GREETINGS.get(text.casefold().strip(' .!?…'))
    if greeting:
        return greeting
    words=set(re.findall(r'[^\W\d_]+',text.casefold()))
    scores=sorted(((len(words & cues),language) for language,cues in LANGUAGE_CUES.items()),reverse=True)
    if scores[0][0]>=2 and scores[0][0]>scores[1][0]:
        return scores[0][1]
    # Short names, numbers, emoji and acknowledgements are ambiguous. Let the
    # user's previous substantive message provide their language in that case.
    if len(re.findall(r'[^\W\d_]', text)) < 6:
        return None
    if len(text.split()) < 2 and not re.search(r'[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]',text):
        return None
    try:
        detector = _detector_factory().create()
        detector.append(text[:2000])
        results = detector.get_probabilities()
        if results and results[0].prob >= .8 and results[0].lang in LANGUAGES:
            return results[0].lang
    except Exception:
        # Missing profiles or ambiguous input must not break otherwise valid chat.
        return None
    return None


def reply_language(text, history, fallback='en'):
    language = detect_language(text)
    if language:
        return language
    for message in reversed(history):
        if message['role'] == 'user':
            language = detect_language(message['content'])
            if language:
                return language
    return fallback if fallback in LANGUAGES else 'en'


def select_context(history, pairs, query):
    """Recent turns plus relevant earlier USER messages, never other users.

    Retain at most 40 delivered pairs for 24 hours. A long AI answer must not
    crowd out something the user said earlier, and no external channel scan or
    permanent fact profile is needed. Historical user text stays untrusted.
    """
    if not pairs:return []
    split=max(0,len(history)-pairs*2)
    recent=history[split:]
    while sum(len(item['content']) for item in recent)>6000:
        recent=recent[2:]
    terms=set(re.findall(r'[^\W\d_]{4,}',query.casefold()))-{
        'what','have','that','this','with','your','about','today','habe','heute',
        'gemacht','kannst','noch','mich','mein','meine','erinnerst','gesagt'}
    candidates=[(i,item) for i,item in enumerate(history[:split]) if item['role']=='user']
    candidates.sort(key=lambda pair:(sum(term in pair[1]['content'].casefold() for term in terms),pair[0]),reverse=True)
    chosen=[];budget=6000
    for index,item in candidates:
        content=item['content']
        if len(content)>budget:continue
        chosen.append((index,{'role':'user','content':content}))
        budget-=len(content)
    return [item for _,item in sorted(chosen)]+recent


def shorten(text, length='short'):
    """Backstop the prompt without splitting a word, link or Unicode character."""
    words, characters = (60, 600) if length == 'short' else (110, 1100)
    text = text.strip()
    matches = list(re.finditer(r'\S+', text))
    end = min(len(text), characters)
    if len(matches) > words:
        end = min(end, matches[words - 1].end())
    if end == len(text):
        return text
    prefix = text[:end]
    # Prefer a complete sentence when a usable one fits.
    sentences = list(re.finditer(r'[.!?。！？](?:\s|$)', prefix))
    if sentences and sentences[-1].end() >= min(80, end // 2):
        return prefix[:sentences[-1].start() + 1].strip()
    if end < len(text) and not text[end].isspace() and not text[end - 1].isspace():
        boundary = prefix.rfind(' ')
        if boundary > end // 2:
            prefix = prefix[:boundary]
    # Never leave an incomplete Markdown link when clipping a verbose answer.
    prefix = re.sub(r'\[[^\]]*$|\[[^\]]*\]\([^)]*$', '', prefix)
    return prefix.rstrip(' ,;:–-') + '…'
