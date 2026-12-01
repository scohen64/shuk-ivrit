# שוק עברית · Shuk Ivrit

A live Hebrew review game for class. The teacher's screen shows the questions, and each student answers on their own phone.

- Students open the site and type the game code, or scan the QR code on the teacher's screen.
- The teacher opens `host.html` with a private link. The questions and answers are stored encrypted in `questions.enc.json`.
- Phones and the teacher's screen talk through public MQTT relays. Messages are encrypted with a key made from the game code, and nothing is stored on a server.
- Music: "Hava Nagila" and "Hevenu Shalom Aleichem" are traditional melodies, arranged here and played by the browser. "Hevenu Shalom Aleichem" follows the [Wikimedia Commons file](https://commons.wikimedia.org/wiki/File:Hevenu_shalom_alechem.mid) by Rabanus Flavus ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), rearranged. The question music is original.
