class_name Lines
extends RefCounted
## What people say when there is nothing pressing. Chosen by who, hour and weather. Mission talk lives with each mission.

const TALK := {
	"prakash_kaka": {
		"any": ["Arre, walk on the left! Left! Same as driving. I have failed better people than you.", "In my day Dadar to Churchgate was eleven minutes. Today, eleven minutes to find the bell.", "My mirror says objects are closer than they appear. My EMI says the same.", "You want licence? First learn horn. Horn is language. One small peep, 'I exist'. Two peeps, 'I exist and I am late'."],
		"rain": ["Rain is simple. Half the speed, double the gap, triple the prayers.", "See that puddle? It is not a puddle. It is a pothole wearing perfume."],
		"night": ["Go home, eat something. Kaka is off duty. Kaka is never off duty."]},
	"sunita_tai": {
		"any": ["Sixty for tomatoes? Sixty! I told him, are they tomatoes or shares?", "Society meeting is on Sunday. Agenda: water, parking, and who is feeding the pigeons. We know who.", "You look thin. Are you eating? Don't answer. I can see."],
		"rain": ["Clothes! The clothes are on the line! Run!", "First rain always smells of 1994. I cannot explain it."],
		"night": ["Gate closes at eleven. I close the gate."]},
	"aaji": {
		"any": ["Come, sit. Not there, that is the cat's place.", "When we came here there was one tap for forty families. We knew everyone's song.", "You people ask the phone if it will rain. I ask my left knee. The knee has never needed charging.", "Take this laddoo. Take two. The second one is for being polite about the first."],
		"rain": ["Told you. Knee.", "Put the radio low. Rain is better."],
		"night": ["Walk carefully, bala. The dogs know you, but the scooters do not."]},
	"ronnie": {
		"any": ["Bro. Bro. See the paint on this bike? That's not red. That's 'Dadar at 7 pm'.", "My name is Raunak, but the streets call me Ronnie. Which streets? This one.", "Sunglasses at night is not fashion, it's commitment. Also I walked into a goat."],
		"rain": ["Not the hair. Anything but the hair."],
		"night": ["Best time to ride. Just you, the sodium lights and nineteen taxis."]},
	"kabir": {
		"any": ["One second, I'm on a call. No. I'm pretending to be on a call. Please keep walking with me.", "I took the 8:12. Which came at 8:26. Which was the 7:58.", "They gave me an ID card with a photo. Every morning it looks fresher than me."],
		"rain": ["Work from home, they said. Home is also leaking."],
		"night": ["If I take the slow local now I can be home by tomorrow."]},
	"vitthal": {
		"any": ["Ram Ram. Four changes of hand, not one address written in words. The lid knows.", "People say 'never wrong'. We are wrong sometimes. We are just wrong on time.", "Forty dabbas, forty kilos. The trick is not strength. The trick is not stopping."],
		"rain": ["Rain is no excuse. Hunger doesn't check the weather."],
		"night": ["Empty dabbas go home at night. They are heavier, somehow."]},
	"raju": {
		"any": ["Cutting? Half a glass, full news.", "Ginger is for the throat, elaichi is for the soul, sugar is for the customer.", "Sixty cups since four o'clock. I don't count cups, I count sighs."],
		"rain": ["Rain is my marketing department.", "Stand under the plastic, not at the edge. The edge is where it pours."],
		"night": ["Last kettle. After this, only philosophy."]},
	"shinde": {
		"any": ["You! Zebra crossing! It is not modern art!", "Thirty years I have shown this hand to cars. At home nobody stops for it.", "Everyone honks at red. Has the light ever changed from shame? No."],
		"rain": ["Signal, whistle, umbrella. God gave me two hands. The department gave me three jobs."],
		"night": ["Night traffic is honest. It is only bad, not also busy."]},
	"zoya": {
		"any": ["State trials next month. My mother says study. I am studying: your off stump.", "Chintu is captain because it's his bat. That is how most things work.", "Come and bat. Six balls. I'll be gentle. I won't."],
		"rain": ["Wet ball skids. I love a wet ball."],
		"night": ["Shadow practice. No ball, no light, no excuses."]},
	"chintu": {
		"any": ["One tip one hand out! Ground floor windows is minus ten! New ball money is you!", "I am captain, opener, keeper and treasurer. The fund is eleven rupees.", "Uncle's car is four runs. Uncle's other car is out."],
		"rain": ["Football! Football! FOOTBALL!"],
		"night": ["Mummy is calling. That is not the word I would use for that volume."]},
	"ira": {
		"any": ["Look at that kettle queue. You can tell the 6:10 was late without checking.", "Everyone talks about smart cities. This one's been smart for ages. It just doesn't come with an app.", "Watch the street for five minutes and tell me what changed. Go on. That's the whole skill."],
		"rain": ["Rain, then trains, then chai. In that order. Every time. Go and see."],
		"night": ["I like it now. The signs do all the talking."]},
	"anand": {
		"any": ["Teekha? Medium? 'Medium' is for people who have given up.", "The pav must be soft, the vada must be loud, the chutney must have opinions."],
		"rain": ["Rain plus vada pav. God's own combo meal."],
		"night": ["Oil is off. Come tomorrow. Come hungry."]},
	"meera": {"any": ["Sorry, I have a test. I always have a test.", "Six letters, 'waits at corners'. It's either 'bus' with extra letters or my sister."], "rain": ["The mogra is happy. I am not the mogra."], "night": ["Home time. Good night."]},
	"kadam": {"any": ["169 in four minutes. 171 when it feels like it.", "Nineteen years. I have never once missed a bus. Think about that.", "Lost something? Found someone? Either way, this window."], "rain": ["Buses are slow, umbrellas are fast. Stand under my roof."], "night": ["The light stays on. That is most of the job."]},
	"bhau": {"any": ["Stand straight. No, that is leaning with ambition.", "Kabaddi is simple. Go, touch, come home. Everything else is fear.", "That chimney? I could tell you the shift by the smoke."], "rain": ["Mud is a mat."], "night": ["Sleep. Muscles are made at night. So are regrets."]},
	"aarav": {"any": ["Sorry, long day. Which platform is this? There's no platform? Very long day."], "rain": ["My notes are now soup."], "night": ["Assignment due at midnight. Started at eleven. Classic."]},
}
const STRANGERS := ["Station is straight, then left at the bookshop.", "Bhai, do you have change for five hundred? Nobody has change for five hundred.", "Is it going to rain? My phone says one thing, the crows say another.", "Vada pav first, questions after.", "Arre, sorry, sorry, sorry.", "This footpath used to be wider. Or I used to be thinner.", "The 169 bus? It comes when you stop waiting."]


static var _chats := {}
static var _told := {}  ## memory lines already used today


static func chats() -> Dictionary:
	if _chats.is_empty():
		_chats = JSON.parse_string(FileAccess.get_file_as_string("res://story/chats.json"))
	return _chats


## What someone remembers comes first, once a day each; then whatever the hour and the weather suggest.
static func pick(id: String) -> String:
	if Game.lives.lives.has(id):
		var memories: Dictionary = Game.lives.lives[id].profile.memories
		for flag: String in memories:
			var key := "%s %s %d" % [id, flag, Game.pulse.day]
			if Game.city.has(flag) and not _told.has(key):
				_told[key] = true
				return memories[flag]
	if not TALK.has(id):
		return STRANGERS[randi() % STRANGERS.size()]
	var t: Dictionary = TALK[id]
	var pool: Array = t.any
	var h := Game.pulse.hour()
	if Game.pulse.rain > 0.25 and randf() < 0.75:
		pool = t.rain
	elif (h > 20.5 or h < 5.0) and randf() < 0.75:
		pool = t.night
	return pool[randi() % pool.size()]
