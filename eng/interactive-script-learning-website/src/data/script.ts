import scene1 from "../assets/scene1.jpg";
import scene2 from "../assets/scene2.jpg";
import scene3 from "../assets/scene3.jpg";
import scene4 from "../assets/scene4.jpg";

export type Who = "ALL" | "N1" | "N2" | "N12" | "Leo" | "Sam" | "LeoSam" | "Mia" | "Monster";

export type Line = { id: number; who: Who; en: string; zh: string; tip?: string; action?: string };
export type Block = { title: string; zh: string; note: string; lines: Line[] };
export type Scene = { key: string; title: string; zh: string; img: string; summary: string; parts: (Line | Block)[] };

let n = 0;
const L = (who: Who, en: string, zh: string, tip?: string, action?: string): Line => ({ id: ++n, who, en, zh, tip, action });

export const scenes: Scene[] = [
  {
    key: "s1",
    title: "Scene 1: The Sneaky Plan",
    zh: "第一幕：偷偷摸摸的計畫",
    img: scene1,
    summary: "午餐時間快結束了，Leo 和 Sam 的便當還是滿滿的！Leo 討厭蔬菜，Sam 一直聊電動。這時「光盤隊長」Mia 走過來了……",
    parts: [
      L("ALL", "Tick-tock, tick-tock, tick-tock...", "滴答、滴答、滴答……", "tick-tock 是時鐘走路的聲音。"),
      L("N1", "It is twelve-thirty on a sunny Tuesday in Class 503. Lunchtime is almost over, and everyone is cleaning up their desks.", "現在是一個晴朗星期二的十二點半，在 503 班。午餐時間快結束了，大家正在收拾桌子。", "almost over＝快要結束了；clean up＝收拾乾淨。"),
      L("N2", "Well, almost everyone! Look at Leo and Sam. Their lunch boxes are still completely full!", "嗯，是「幾乎」每個人啦！看看 Leo 和 Sam，他們的便當盒還是完全滿滿的！"),
      {
        title: "Chant 1: Picky Eater Blues",
        zh: "節奏唸謠 1：挑食鬼藍調",
        note: "2-2-3 拍子：跟著「啪啪・啪啪・啪啪啪」打節奏！",
        lines: [
          L("Leo", "Broccoli, carrots, corn on my plate!", "花椰菜、紅蘿蔔、玉米在我的盤子上！"),
          L("LeoSam", "Green food, orange food—WAIT, WAIT, WAIT!", "綠色的食物、橘色的食物——等等、等等、等等！"),
          L("ALL", "Tick-tock, tick-tock, time to eat!", "滴答、滴答，吃飯時間到！", "time to + 動作＝該做…的時候了。"),
        ],
      },
      L("Leo", "Ugh! I hate vegetables! Why can't we just eat fried chicken and ice cream every day?", "噁！我討厭蔬菜！為什麼我們不能每天只吃炸雞和冰淇淋就好？", "Why can't we…?＝為什麼我們不能…？"),
      L("Sam", "Blah, blah, blah... Hey, Leo! Did you see that cool robot in my video game last night?", "啦啦啦……嘿，Leo！你昨晚有看到我電玩裡那個超酷的機器人嗎？", "Did you see…?＝你有看到…嗎？"),
      L("ALL", "Beep, boop, beep, boop!", "嗶、啵、嗶、啵！", "機器人的聲音。"),
      L("Sam", "It went boom.", "它「轟」的一聲。", "It went + 聲音＝它發出…的聲音。"),
      L("ALL", "BOOM", "轟！"),
      L("Sam", "It went crash", "它「匡啷」一聲。"),
      L("ALL", "CRASH", "匡啷！"),
      L("Sam", "It went bang!", "它「砰」的一聲！"),
      L("ALL", "Bang, bang, BANG!", "砰、砰、砰！"),
      L("Leo", "Shhh! Forget about your robot, Sam! Look at the clock! If we don't finish our lunch in two minutes, we can't go out to play!", "噓！別管你的機器人了，Sam！看時鐘！如果我們兩分鐘內沒吃完午餐，就不能出去玩了！", "If…＝如果…；forget about＝別再想…了。"),
      L("Sam", "Oh, no! What should we do? And look! Mia is walking this way! She is the strict \"Clean-Plate Captain\"!", "喔不！我們該怎麼辦？你看！Mia 往這邊走過來了！她是很嚴格的「光盤隊長」！", "this way＝往這邊。"),
      L("ALL", "Wee-oo! Wee-oo! Wee-oo!", "喔咿——喔咿——喔咿——！", "警報器的聲音。"),
      L("Mia", "Stop right there, you two! Every Tuesday, you are the last ones to finish! Show me your plates right now!", "你們兩個，給我站住！每個星期二，你們都是最後吃完的！現在馬上把盤子給我看！", "right now＝馬上；right there＝就在那裡。"),
      L("Leo", "Ha-ha-ha... Good afternoon, Captain Mia! Everything is super delicious today! We are almost done!", "哈哈哈……Mia 隊長，午安！今天每一樣都超好吃！我們快吃完了！", "done＝完成了。"),
      L("Mia", "Really? I hope you are telling the truth. Remember our class rule: Finish your food and never waste a single bite!", "真的嗎？我希望你說的是實話。記住我們的班規：把食物吃完，一口都不能浪費！", "tell the truth＝說實話；a single bite＝一口。"),
      L("N1", "Mia turns around and walks back to the front of the classroom to check the soup pot.", "Mia 轉身走回教室前面，去查看湯桶。", "turn around＝轉身。"),
      L("Leo", "Hehe... That was close! Quick, Sam! Nobody is looking! Let's tiptoe to the back and dump our food into the leftover bucket!", "嘿嘿……好險！快點，Sam！沒有人在看！我們踮腳走到後面，把食物倒進廚餘桶！", "That was close!＝好險！"),
    ],
  },
  {
    key: "s2",
    title: "Scene 2: The Monster Wakes Up",
    zh: "第二幕：怪獸醒來了",
    img: scene2,
    summary: "兩人偷偷把飯菜倒進廚餘桶，結果跑出一隻巨大的綠色「剩食怪獸」！大家越浪費，牠就長越大。勇敢的 Mia 發現了牠的弱點！",
    parts: [
      L("N2", "Leo and Sam hold their heavy lunch boxes. They walk slowly and quietly to the big green bucket in the corner.", "Leo 和 Sam 拿著沉甸甸的便當盒，慢慢地、安靜地走向角落那個綠色大桶子。", "slowly 慢慢地；quietly 安靜地。"),
      L("ALL", "Tip-toe, tip-toe, tip-toe...", "踮腳、踮腳、踮腳……"),
      L("LeoSam", "One, two, three—DUMP! SPLASH!", "一、二、三——倒！嘩啦！"),
      L("ALL", "Rumble, rumble, rumble... BOOM!", "轟隆、轟隆、轟隆……砰！"),
      L("Monster", "BUUUUUUURP! Oh, yeah! Finally, I am awake! Yummy, yummy wasted rice! Delicious, cold broccoli! Thank you for feeding me!", "嗝——！喔耶！我終於醒了！好吃好吃，被浪費的白飯！美味的冷花椰菜！謝謝你們餵我！", "burp＝打嗝；Thank you for…＝謝謝你…。"),
      L("LeoSam", "AHHHHH! Help! There is a giant green monster in the trash bucket!", "啊啊啊！救命！垃圾桶裡有一隻巨大的綠色怪獸！", "There is…＝有一個…。"),
      L("Monster", "Ha-ha-ha! I am the Leftover Monster! Every time kids throw away their lunch, I grow bigger, stronger, and smellier!", "哈哈哈！我是剩食怪獸！每次小朋友把午餐丟掉，我就會變得更大、更壯、更臭！", "字尾 -er＝更…：big→bigger、strong→stronger、smelly→smellier。"),
      L("N1", "Oh, no! Look at the monster! He is as tall as the whiteboard now, and his belly is huge!", "喔不！看那隻怪獸！他現在跟白板一樣高了，肚子超級大！", "as tall as…＝跟…一樣高。"),
      L("Monster", "Thank you, Leo! Thank you, Sam! You waste so much food every day. Now I am ready to eat all the desks and chairs in Class 503!", "謝啦，Leo！謝啦，Sam！你們每天浪費這麼多食物。現在我準備好把 503 班所有的桌椅都吃掉了！", "be ready to…＝準備好要…。"),
      L("ALL", "GASP!", "（倒抽一口氣）啊！"),
      L("Mia", "Stop right there, you smelly monster! Class 503, don't be afraid! Look at the monster's belly—when kids eat their food, he loses his power and gets smaller!", "站住，你這臭怪獸！503 班，不要怕！看怪獸的肚子——當小朋友把食物吃掉，他就會失去力量、變小！", "don't be afraid＝不要害怕。"),
    ],
  },
  {
    key: "s3",
    title: "Scene 3: The Battle of the Clean Plates",
    zh: "第三幕：光盤大作戰",
    img: scene3,
    summary: "Mia 隊長帶領全班拿起湯匙和筷子反擊！Sam 發現白飯又甜又香，怪獸開始縮小。輪到 Leo 挑戰可怕的花椰菜了！",
    parts: [
      L("Mia", "Everyone, pick up your spoons and chopsticks! Let's defeat this monster together! Ready, set, ATTACK!", "大家，拿起你們的湯匙和筷子！我們一起打敗這隻怪獸！預備、開始、進攻！", "Ready, set, …＝預備備，…！"),
      L("ALL", "YES, CAPTAIN MIA!", "是的，Mia 隊長！"),
      L("Mia", "Sam! You are up first! Put down your toys, stop talking about video games, and start eating your lunch right now!", "Sam！你先上！放下玩具、別再聊電玩，現在馬上開始吃午餐！", "You are up＝輪到你了；stop + V-ing＝停止做…。"),
      L("Sam", "Munch, munch, munch! Hey, this rice is actually really sweet and warm! I can't stop eating! Munch, munch, munch!", "嚼嚼嚼！嘿，這白飯其實又甜又溫熱耶！我停不下來了！嚼嚼嚼！", "actually＝其實。"),
      L("Monster", "Ouch! Stop it! Stop chewing so loudly! My power is going down! I am shrinking!", "哎唷！住手！不要嚼那麼大聲！我的力量在下降！我在縮小！", "go down＝下降。"),
      L("ALL", "Pssssssssshhhhhh—!", "咻——（消氣的聲音）"),
      L("Mia", "Way to go, Sam! Now, Leo! The monster is still as big as a bear! It is your turn to be a hero! Eat that green broccoli!", "做得好，Sam！現在換你了，Leo！怪獸還像熊一樣大！輪到你當英雄了！把那顆綠色花椰菜吃掉！", "Way to go!＝做得好！It is your turn＝輪到你了。"),
      L("Leo", "Me?! Why me?! That broccoli looks like a scary green tree! I don't want to eat it!", "我？！為什麼是我？！那花椰菜看起來像一棵可怕的綠色大樹！我不想吃！", "look like＝看起來像。"),
      L("Monster", "Yes, Leo! Listen to me! Vegetables are yucky! Throw them in the bucket and make me strong again!", "沒錯，Leo！聽我的！蔬菜很噁心！把它們丟進桶子，讓我再變強壯！"),
      L("Mia", "Don't listen to him, Leo! Think about the farmers who worked hard under the hot sun to grow this food! Be brave! You can do it!", "別聽他的，Leo！想想那些在大太陽下辛苦工作、種出這些食物的農夫！勇敢一點！你做得到！", "You can do it!＝你做得到！"),
      L("Leo", "Okay, Captain Mia! For Class 503... and for the farmers! Here I go! One, two, three...", "好的，Mia 隊長！為了 503 班……也為了農夫！我要上了！一、二、三……", "Here I go!＝我來了！"),
      L("ALL", "CRUNCH! CRUNCH! CRUNCH!", "喀滋！喀滋！喀滋！"),
      {
        title: "Song 1: The Monster Is Falling Down",
        zh: "歌曲 1：怪獸倒下來了",
        note: "🎵 曲調：《London Bridge Is Falling Down》倫敦鐵橋垮下來",
        lines: [
          L("ALL", "The monster is falling down, falling down, falling down!", "怪獸倒下來、倒下來、倒下來！", undefined, "👏 拍手 (clap)"),
          L("ALL", "The monster is falling down, bye-bye monster!", "怪獸倒下來，怪獸掰掰！"),
          L("Monster", "Oh no, I am shrinking fast, shrinking fast, shrinking fast!", "喔不，我縮得好快、縮得好快、縮得好快！"),
        ],
      },
    ],
  },
  {
    key: "s4",
    title: "Scene 4: Victory and a Funny Twist",
    zh: "第四幕：勝利與好笑的大反轉",
    img: scene4,
    summary: "Leo 發現花椰菜超好吃！便當盒都空了，怪獸變得像螞蟻一樣小逃走了。最後 Leo 竟然想再來一碗花椰菜！",
    parts: [
      L("Leo", "Hey... Wait a minute! Why didn't anyone tell me?! This green broccoli is sweet, juicy, and DELICIOUS!", "嘿……等一下！怎麼都沒人告訴我？！這綠花椰菜又甜又多汁又好吃！", "Wait a minute!＝等一下！"),
      L("Sam", "Slurp! My vegetable soup is super yummy, too! Look at our lunch boxes, Mia—they are completely empty and shining clean!", "咻嚕！我的蔬菜湯也超好喝！Mia，看我們的便當盒——完全空了，而且亮晶晶！"),
      L("Monster", "Nooooo! Empty plates! Clean bowls! No leftovers anywhere! I am shrinking! Now I am as tiny as an ant! I have to get out of here! Bye-bye!", "不——！空盤子！乾淨的碗！到處都沒有剩菜！我在縮小！我現在跟螞蟻一樣小了！我得快點離開這裡！掰掰！", "have to＝必須；get out of here＝離開這裡。"),
      L("ALL", "Zoooooop—POP!", "咻——啵！"),
      L("Mia", "Hooray! The Leftover Monster is gone! Great job, Class 503! We saved our classroom!", "萬歲！剩食怪獸不見了！503 班，做得好！我們拯救了教室！", "Great job!＝做得好！"),
      L("N1", "From that day on, nobody in Class 503 ever wasted food again.", "從那天起，503 班再也沒有人浪費食物了。", "From that day on＝從那天起。"),
      L("N2", "Every student learned the golden rule of lunchtime: Take what you need, and eat what you take!", "每個學生都學會了午餐的黃金守則：需要多少拿多少，拿了就要吃完！", "golden rule＝黃金守則（最重要的規則）。"),
      {
        title: "Song 2: Yummy Feeling!",
        zh: "歌曲 2：好吃的感覺！",
        note: "🎵 曲調：《Can't Stop the Feeling!》",
        lines: [
          L("LeoSam", "I got this yummy feeling inside my tummy!", "我的肚子裡有一種好吃的幸福感！", undefined, "🎤 唱歌 (sing)"),
          L("ALL", "So just eat, eat, eat! Clean your plate, plate, plate!", "所以就吃、吃、吃！把盤子吃乾淨、乾淨、乾淨！", undefined, "👏 拍手 (clap)"),
          L("ALL", "No more waste, no more waste, Class 503 is GREAT!", "不再浪費、不再浪費，503 班最棒！"),
        ],
      },
      L("Sam", "My tummy is full, I have lots of energy, and we still have ten minutes to go outside and play!", "我的肚子飽飽的，我充滿活力，而且我們還有十分鐘可以出去玩！", "lots of＝很多。"),
      L("Leo", "Um... Excuse me, Captain Mia? I have a very important question!", "呃……不好意思，Mia 隊長？我有一個非常重要的問題！"),
      L("Mia", "Yes, Leo? What is it?", "什麼事，Leo？是什麼問題？"),
      L("Leo", "Can I have a second bowl of broccoli, please?!", "請問我可以再來第二碗花椰菜嗎？！", "Can I have…, please?＝請問可以給我…嗎？"),
      {
        title: "Chant 2: Victory Cheer",
        zh: "節奏唸謠 2：勝利歡呼",
        note: "全班一起大聲喊！💪",
        lines: [
          L("N12", "Who won the battle?", "誰贏了這場戰鬥？", "won 是 win（贏）的過去式。"),
          L("ALL", "Class 503! Clean plates, happy earth! Thank you!", "503 班！盤子光光，地球開心！謝謝大家！"),
        ],
      },
    ],
  },
];

export const isBlock = (p: Line | Block): p is Block => "lines" in p;
export const allLines: Line[] = scenes.flatMap((s) => s.parts.flatMap((p) => (isBlock(p) ? p.lines : [p])));
