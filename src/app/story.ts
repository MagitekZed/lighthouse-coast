// The story told along the campaign: a letter before each coast, and after
// it a page of the log that the last keeper left there. Nothing in the game waits on any of it.

/** The coasts that have something to read: each has a stamp and a drawing in every print. */
export type StampId = 'first-light' | 'two-clocks' | 'blind-side' | 'yellow-fields' | 'stepping-stones' | 'haar' | 'old-station' | 'shifting-bar' | 'equinox' | 'long-gallery' | 'oxbow';

export interface Paper {
  /** What `Progress.told` keeps once it has been read. */
  readonly id: string;
  readonly kind: 'letter' | 'page';
  readonly coast: StampId;
  /** At the head of a letter, whose paper it is on. On a page, the station. */
  readonly from: string;
  readonly date: string;
  readonly text: readonly string[];
}

/** What the Office sends has its name printed at the head. */
export const OFFICE = 'Harbour Office';
const letter = (coast: StampId, date: string, ...text: string[]): Paper =>
  ({ id: `letter:${coast}`, kind: 'letter', coast, from: OFFICE, date, text });
/** From Pell alone, on paper of his own. */
const note = (coast: StampId, date: string, ...text: string[]): Paper => ({ ...letter(coast, date, ...text), from: 'J. Pell' });
const page = (coast: StampId, from: string, date: string, ...text: string[]): Paper =>
  ({ id: `page:${coast}`, kind: 'page', coast, from, date, text });

/** In the order they are come by. */
export const PAPERS: readonly Paper[] = [
  letter('first-light', '18 January',
    'Thank you for taking the post. I should admit that we had stopped expecting anyone to.',
    'You may have heard of Edith Fenn. She had charge of the whole coast, with a boy at each station to light up when she was at another. Eleven years ago the lights went out one by one, from south to north, and in under three weeks there were none left. Nobody has seen Fenn since.',
    'Ships have had to go round the outside of the islands all that time. It costs them the best part of a week, and a few captains have told us they would like to try the inside passage again, if somebody will light it.',
    'So we are starting at Ferrow. There is still a lamp standing on Gull Head, and the boatman there says it turns. Two sloops are due on the night you arrive.',
    'Do write and tell me how you get on.'),
  page('first-light', 'Ferrow', '4 September',
    'Fine and clear, with a light wind from the west. I put the lamp out at sunrise, once the last of the boats was in. It is the first time in twenty-two years that I have done that without meaning to light it again at dusk.',
    'I let the clockwork run down, greased everything that moves, and wrapped the glass in the flannel sheets from the spare bed. If somebody does come after me I don\'t want them to spend their first week scraping off rust.',
    'Mrs Tull at the shop asked what was wrong with it and I said I was waiting for a part. She gave me a loaf for the journey and wouldn\'t take any money for it.'),

  letter('two-clocks', '24 January',
    'Your letter came on Thursday with the page from the log folded up inside it, and I have read it several times now. The official account is that the lamps failed one after another, and that Fenn was washed off the rocks at Lantern Haven in a gale while she was trying to mend the last of them. I know it quite well, because I am the one who copied it out, and there is nothing in it about flannel sheets.',
    'I haven\'t told anybody here yet. I would like to know first whether there are any more pages, so please keep an eye out for them.',
    'In the meantime the captains want to go on as far as Marrow. There is a reef in the Orrin Gate called the Tines, and it lies so close to the channel that a ship can be on the rocks before the beam comes round again. I believe Fenn always kept two lamps there.',
    'I have put in some tea, as I am told the shop there has closed.'),
  page('two-clocks', 'Marrow', '7 September',
    'Cloudy, and the wind has gone round to the south. I put out both lamps for good as soon as it was light.',
    'I ought to write down properly what I have been looking at, because I don\'t think I explained it very well to the Office. There is a piece of flat water off the mouth of the Gate. It is perhaps a quarter of a mile across, and it stays smooth when everything around it is choppy. I watched the same thing off Ferrow all through August, just beyond the Kettle. The boy who lights up for me here says there was nothing like it at Marrow until the night after I put Ferrow out.',
    'I pointed it out to the pilot, who said it was the tide. He has worked this water for forty years and he didn\'t believe it any more than I did.'),

  letter('blind-side', '30 January',
    'I asked about the flat water down at the harbour, as if it were something I had read in a book. Two of the pilots laughed. The third is the oldest of them, and he used to work the inside passage. He said that somebody had asked him about it once before, and that he had told her it was the tide.',
    'Hollin is next. There is high ground on both sides of the channel there, so some of the water will be in shadow wherever you build. Fenn got round it with mirrors. I found the receipt for them in a drawer, where they were entered as "dressing table, two", so I think she must have had an argument with our accounts department and lost it.',
    'I will see that yours are put down as mirrors.'),
  page('blind-side', 'Hollin', '10 September',
    'Rain until noon. The keeper\'s house here is tucked in behind Gaunt Head, and you can\'t see the open water from any of the windows. I hadn\'t realised how much I wanted that. I slept for ten hours.',
    'In the evening I lit the lamp as usual and walked up over the top to have a look. The flat water had come right in to the mouth of the Throat. I went back down and put the lamp out, and then I climbed up again with a blanket and sat there to see what it would do. It stayed until about two in the morning. Then it moved off to the north, faster than I could have rowed. The next lamp in that direction is the one at Colza Vale, and the boy there hasn\'t missed a night since June.',
    'I have written to the Office twice now and had no answer. I expect they are busy.'),

  letter('yellow-fields', '6 February',
    'I went to look for those two letters of hers and found them in our own files. Nobody had answered either of them. I will tell you what is in them as soon as I have a quiet hour.',
    'I think you will like Colza Vale. It is colza oil you have been burning all this time, and the harbour there is right beside the fields, so for once you can grow your own. A field takes a few days to pay for itself, though, and you will have three channels to light by the end of your stay. Some mornings it will be a choice between a field and a lamp.',
    'I should warn you that not everyone will be pleased to see you. Most people there remember the autumn the lights went out, and some of them lost family to it. If they are short with you, please try not to take it personally.'),
  page('yellow-fields', 'Colza Vale', '13 September',
    'The Mary Alder went onto the Threshers last night. She was two days early, and nobody had thought to look out for her. I had sent the boy home and put the lamp out myself at ten. There were six aboard and four of them got ashore.',
    'I was standing right beside the lamp when I heard her strike, and I had the matches in my coat. I did light it then, so that the boats could see what they were doing, and I kept it lit until they had finished. By that time the flat water was lying about half a mile out.',
    'Everybody here has been very kind to me. They think the lamp failed, and I haven\'t told them otherwise.'),

  letter('stepping-stones', '14 February',
    'I read the page from Colza Vale at my desk, and then I had to go and stand outside for a while. Everybody on this coast knows about the Mary Alder, and I had always been told that the lamp failed her.',
    'I would like to read Fenn\'s two letters again beside that page before I tell you what is in them, so please give me another week.',
    'At Garsby the shore is too far back to help you much. You will have to put your lamps on the stones down the middle of the sound, and build a jetty at each one you use. They all cost the same to land on, so look first for the ones that can see the most water. The ships will come along the north side to begin with, and later by Back Sound as well.',
    'You can have a long lens fitted from now on. The beam is narrower, but it reaches a good deal further. The makers had put the first one aside for a duke with a telescope, and I am afraid I was rather short with them.'),
  page('stepping-stones', 'Garsby', '15 September',
    'Bright and cold, with the wind in the north-west. Yesterday I asked the boats to stay in for a few days, and said that the lamps were giving trouble here as well. After the Mary Alder nobody argued.',
    'We keep three lamps on the stones. Last night I left all three of them burning to begin with, and watched from the boat. The flat water went from one to another and didn\'t stay by any of them for more than half an hour. Around midnight I rowed round and put out two. It went straight to the one that was left, and it was still there when the sun came up, lying so close in that the weed on the rock had stopped moving.',
    'I had to cross the edge of it to get to the lamp and put it out. It felt like any other water, and the boat went over it just the same. I have blisters on both hands from the rowing and will have to wrap them up before I go on to Saint Brannoc.'),

  letter('haar', '22 February',
    'I said I would tell you about Fenn\'s letters. She wrote both of them in the August before the lights went out. In the first she asks us to keep all ships out of the inside passage until further notice. In the second she asks again, and says that unless we answer she will have to start putting out the lights. They had been stamped and left in the tray for the next meeting.',
    'It is my stamp. I was nineteen, and stamping things was my job, and I don\'t remember either of them. If anybody had read them, the Mary Alder would have been told to keep outside.',
    'I did ask here whether we ought to stop, and was told that the captains have booked their sailings and will come with or without a light. So I had better tell you about Saint Brannoc.',
    'A beam won\'t carry far in the fog there, but a ship can steer by the sound of a bell without seeing anything at all, so you will want some bell buoys. The bigger ships have started coming through as well, and once one of those is aground it takes longer to get her off.'),
  page('haar', 'Saint Brannoc', '17 September',
    'Fog since yesterday, so thick that I couldn\'t see the lantern from the foot of the tower. I left it burning. If I couldn\'t see it from there, nothing out at sea was going to.',
    'Around midnight the bell out at the Skerries stopped. There was a swell running and it had been ringing steadily all evening, and it stopped halfway through, the way a bell does if you put your hand on it. I counted to a hundred and ten before it started again. A few minutes later the next bell along did the same thing, and then the one after that, which is the nearest to the harbour.',
    'I went up and put out the lamp, and sat on the stairs until it got light. All the bells were ringing by then.'),

  letter('old-station', '2 March',
    'I asked the harbour master whether a bell buoy could stop ringing with a swell running. He said it couldn\'t, not unless somebody had hold of it, and then he wanted to know which of ours was broken.',
    'There are four lighthouses at Thornwick already, three along the spit and one on the islet, and as far as anybody can tell they only need lighting. Fenn had them turning to meet ships that came up the Old Deep, on the south side of the spit. That silted up years ago, and your ships will have to use the New Deep, on the north side, so you will probably want to set some of the lamps turning the other way.',
    'That at least costs nothing, which is just as well, because I am afraid I have very little oil to send you. Most of last month\'s went on bells and this month\'s hasn\'t come in yet. Meanwhile they are dredging the Old Deep, and expect to have it open again before you leave, so you may find yourself lighting both.'),
  page('old-station', 'Thornwick', '19 September',
    'Clear at last, with hardly any wind. I learned the work here, before I had a station of my own, and I could still find my way up all four towers in the dark. I put out three of them at nightfall and kept the one on Long Neb.',
    'Once the flat water had come in and settled, I turned the lamp by hand, very slowly, down along the Old Deep, the way I would for a ship in trouble. The flat water went with it. When I stopped, it stopped, and when I brought the light back it came back too. I did that three times, in case I was only seeing what I expected to see. The boy was up there with me by then and he saw it as well.',
    'I don\'t know yet what use it is to know that. I put the lamp out about one, and walked him home, and asked him not to talk about it for the time being.'),

  letter('shifting-bar', '10 March',
    'I believe what Fenn wrote at Thornwick, though I couldn\'t tell you what it means. It made me think that somebody besides me ought to see her two letters, so I took them to the harbour master. He asked whose stamp it was, and when I told him he was very decent about it. Then he said that eleven years was a long time, and that I should put them back in the file. They are in my coat at the moment.',
    'Skelby is next, and I can\'t send you a proper chart of it. The sand in the estuary is only supposed to shift a few times a year, after a bad blow, but we have sent four surveyors and no two of them have drawn the same thing. Do look the water over afresh each morning, even if you were quite happy with it the night before. By the end of the week you will have ships coming in from three sides, and probably some fog.',
    'The surveyors did all agree about the inn, and say you should have the eels.'),
  page('shifting-bar', 'Skelby', '21 September',
    'Low cloud all day and no wind to speak of. At every other station I have had some way of telling where it was, even in the fog. Here there is flat water all over the estuary whenever the tide is out, and I stood on Long Dun with the glass for most of the afternoon without being able to say which of it was only shallow.',
    'The pilot looks worn out. After a gale he has always had a month or two to go round with his marker poles before the bar moved again. Now there has been a new shoal two mornings running, in a flat calm. I asked him which night it had started, and it was the night I put out the lamps at Thornwick.',
    'I am not going to light the lamps here tonight. He has promised to write to me at Lantern Haven and say whether the sand has stopped, and I didn\'t like to tell him that I won\'t be there for very long.'),

  letter('equinox', '19 March',
    'Lantern Haven is the last station on our list. I am sorry to say that you will be there for the equinox, so expect gales, and expect the tide to turn round on you from one day to the next.',
    'I hope you know how much you have done. More than two hundred ships have come up the inside passage since January, and before that there had been none for eleven years. People have started coming down to the quay here in the evenings to watch the boats come in, and yesterday there was a man selling hot pies.',
    'There is one other thing. I had a note this morning from the boatman at Ferrow. He says there is a patch of water off the Kettle that has gone quite flat, and he wants to know what he ought to do about it. I haven\'t answered him yet.'),
  page('equinox', 'Lantern Haven', '23 September',
    'It blew hard from the south-west all night and is only now dying down. This is the last of them. I have put out the lamp, drained the oil into cans and got the cans down to the boat, which took most of the morning.',
    'The flat water comes to a lamp that is lit night after night, and as long as there is only the one it stays by it. I am as sure of that as I am ever going to be. That means it isn\'t enough to put them all out, because sooner or later somebody will come along and light one again, and I wouldn\'t blame them for it.',
    'I have thought of something else that might work, and I am going north to try it. I have enough oil to last the winter if I am careful with it.',
    'If you have found this because you have come to light the lamps again, I wish you would come and find me first.'),

  note('long-gallery', '27 March',
    'I have had the page from Lantern Haven for two days now, and the last line of it has rather got in the way of my work. The harbour master considers the job finished. You should have had his letter of thanks, and he would like the file closed by the end of the month.',
    'So this is from me and not from the Office, and I would be glad if you didn\'t mention it. There are a few small places further north that kept lights of their own once. The first of them is Ulgarth. No ship has called there in eleven years, and they are asking for flour, lamp glass and a doctor. That seems to me a good enough reason for going, and if you should happen to find out where Fenn went, so much the better.',
    'The way in is a long inlet between cliffs. It turns twice before it reaches the town, so a lamp in one part of it can\'t be seen from the next, and at the bends the rock comes down so steeply that there is no room for a tower. They tell me there are ledges, though, and that the light used to be handed along from one mirror to another.',
    'I have sent some oil of my own. The accounts department believes it is for a stove.'),
  page('long-gallery', 'Ulgarth', '28 September',
    'Rain, clearing towards evening. There is no station here, only a few old mirrors in a shed, so I have been using the lamps from the boat.',
    'If the flat water comes to a single lamp and stays by it, then it ought to be possible to take it somewhere, by lighting a lamp, waiting until it comes, and then lighting another further on. I tried it last night. It came in from the sea a little after one and followed me up as far as the first bend, and there it stopped, because the next lamp was round the corner and it couldn\'t have seen it any more than I could. So I put out the lamp behind it, climbed up to the ledge and stood a mirror there. It had gone round the corner before I had finished wedging the thing upright.',
    'An old man brought me down some soup and wanted to know who I was signalling to. I told him I was testing the mirrors, and he said that they seemed to be working.',
    'I am leaving them where they are, since they are too heavy for the boat and somebody may want them one day.'),

  note('oxbow', '4 April',
    'I closed the file on the last day of the month, as I had been told to, and then I opened another one and wrote "Stoves" on the front. Your page from Ulgarth is the first thing in it. I was glad to read about the old man and the soup.',
    'The next town up is Ennersby. There is a big green hill in front of it, and the channel, which they call the Halter, goes nearly all the way round the hill before it gets to the quay. You can\'t see one side from the other, so a lamp will only ever do for half of it. There is another way in from the east as well, through a pool called the Byre, and they hope to have it open by your second night.',
    'They have three lamps of their own there. When they heard from Ulgarth that ships were coming they lit the one above the pool the same evening, and then the other two, and they have kept all three burning ever since so that you would find them ready. They also mention that the pool has been unusually calm this past week, and they take it for a good sign. I haven\'t written back to say anything different.',
    'The boatman at Ferrow has been in touch again too. The flat patch off the Kettle has gone, and he says I needn\'t trouble to answer his last letter.'),
  page('oxbow', 'Ennersby', '2 October',
    'Fair, with a cold wind from the east. They have three lamps of their own here, and I asked them to leave them dark until I was well past. They said that was no trouble, as they only light them when there is a ship expected.',
    'I came round the Halter after dark with a lamp in the stern for the flat water to follow. I was looking behind me when I should have been looking in front, and I put the boat on one of the Milkmaids. The current runs hard on that side and it had begun to roll her over. I had got as far as taking my boots off when the flat water came up round us, and after that she sat as quietly as if she had been pulled up on a beach. I put my boots on again and had some supper.',
    'I don\'t suppose it meant anything by it. It came to the lamp, as it always does. But I have spent most of the last two months trying to keep everybody else away from it, and last night I slept for six hours in the middle of it.',
    'Two men rowed out for me in the morning. The boat only needs one plank, so I should be able to go on tomorrow. I have noticed that I look round now and then to make sure it is still there.'),
];

const find = (id: string): Paper | null => PAPERS.find((p) => p.id === id) ?? null;
export const letterFor = (coast: string): Paper | null => find(`letter:${coast}`);
export const pageFor = (coast: string): Paper | null => find(`page:${coast}`);
/** Those that have been read, to be read again. */
export const papersRead = (told: readonly string[]): Paper[] => PAPERS.filter((p) => told.includes(p.id));
