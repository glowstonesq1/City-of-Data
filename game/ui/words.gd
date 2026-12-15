class_name Words
extends RefCounted
## Interface text in English, Hindi and Marathi. Conversation stays in Mumbai English.

const ALL := {
	"play": ["Walk into Dadar", "दादर चलें", "दादरला चला"], "new_game": ["New game", "नया खेल", "नवीन खेळ"], "sure": ["This replaces your saved game. Sure?", "पुराना खेल मिट जाएगा। पक्का?", "जुना खेळ पुसला जाईल. नक्की?"], "continue": ["Continue", "जारी रखें", "पुढे चालू"], "quit": ["Quit", "बाहर", "बाहेर"], "resume": ["Resume", "वापस", "परत"], "save": ["Save", "सहेजें", "जतन करा"],
	"who": ["Who are you today?", "आज आप कौन हैं?", "आज तू कोण?"], "outfit": ["Outfit", "कपड़े", "कपडे"], "skin": ["Skin", "त्वचा", "त्वचा"], "hair": ["Hair", "बाल", "केस"], "height": ["Height", "कद", "उंची"], "settings": ["Settings", "सेटिंग्स", "सेटिंग्ज"], "journal": ["Journal", "डायरी", "वही"], "pulse": ["Pulse", "नब्ज़", "नाडी"],
	"map": ["Map", "नक्शा", "नकाशा"], "people": ["People", "लोग", "माणसं"], "everyday": ["Everyday", "रोज़ाना", "रोजचं"], "student": ["Student", "विद्यार्थी", "विद्यार्थी"], "engineer": ["Engineer", "इंजीनियर", "इंजिनिअर"],
	"quality": ["Graphics", "ग्राफ़िक्स", "ग्राफिक्स"], "language": ["Language", "भाषा", "भाषा"], "subtitles": ["Subtitles", "उपशीर्षक", "उपशीर्षके"], "text_scale": ["Text size", "अक्षर आकार", "अक्षर आकार"], "camera_motion": ["Camera motion", "कैमरा हलचल", "कॅमेरा हालचाल"],
	"sensitivity": ["Look speed", "देखने की गति", "बघण्याचा वेग"], "invert_y": ["Invert look", "उल्टा देखें", "उलट बघा"], "master": ["Volume", "आवाज़", "आवाज"], "ambience": ["City sounds", "शहर की आवाज़", "शहराचा आवाज"], "effects": ["Effects", "प्रभाव", "परिणाम"], "music": ["Music", "संगीत", "संगीत"],
	"controls": ["Controls", "नियंत्रण", "नियंत्रण"], "talk": ["Talk to", "बात करें:", "बोला:"], "drive": ["Drive", "चलाएँ", "चालवा"], "leave": ["Get out", "उतरें", "उतरा"], "jump": ["Jump", "कूदें", "उडी"], "run": ["Run", "दौड़ें", "धावा"], "use": ["Use", "करें", "करा"], "phone": ["Phone", "फ़ोन", "फोन"], "horn": ["Horn", "हॉर्न", "हॉर्न"],
	"empty_journal": ["Nothing here yet. Walk around, ask people things.", "अभी कुछ नहीं। घूमिए, लोगों से पूछिए।", "अजून काही नाही. फिरा, लोकांशी बोला."], "found": ["New in your journal", "डायरी में नया", "वहीत नवीन"], "back": ["Back", "पीछे", "मागे"], "note": ["City note", "शहर की बात", "शहराची गोष्ट"], "story": ["Story", "कहानी", "गोष्ट"], "notes": ["City notes", "शहर की बातें", "शहराच्या गोष्टी"], "be": ["Be", "बनें:", "व्हा:"], "start": ["Start the story", "कहानी शुरू करें", "गोष्ट सुरू करा"], "aside": ["Put it aside for now", "अभी रहने दें", "सध्या राहू द्या"], "hint": ["Hint", "संकेत", "सूचना"], "photo": ["Photo", "फ़ोटो", "फोटो"],
	"depth": ["Explain it like", "कैसे समझाएँ", "कसं सांगू"],
}


static func t(key: String) -> String:
	var row: Array = ALL.get(key, [key, key, key])
	return row[{"en": 0, "hi": 1, "mr": 2}.get(Game.settings.language, 0)]
