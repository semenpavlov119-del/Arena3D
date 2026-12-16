// Story is authored in small, independently previewable clips. No voice tracks.
const CAMPAIGN_STORY = {
    title:{ru:'АРЕНА — оборванный сигнал',en:'ARENA — Broken Signal'},
    speakers:{operator:{ru:'Маяк',en:'Beacon'},scout:{ru:'Разведчик',en:'Scout'},recording:{ru:'Запись заставы',en:'Outpost recording'},districts:{ru:'Освобождённые районы',en:'Liberated districts'}},
    chapters:[]
};
function storyChapter(map,ru,en,clips) {CAMPAIGN_STORY.chapters.push({map,title:{ru,en},clips});}
function storyClip(id,ru,en,lines) {return {id,blocking:['intro','beat','outro','recording'].includes(id),title:{ru,en},lines:lines.map(([speaker,ru,en])=>({speaker,ru,en}))};}
storyChapter('city','Первый свет','First Light',[
    storyClip('intro','Вступление','Briefing',[
        ['operator','Противник захватил сеть «АРЕНА». Города больше не слышат друг друга.','The enemy controls the ARENA network. Our cities can no longer hear each other.'],
        ['operator','Разведчик, в этом районе погас свет. Последняя эвакуационная группа молчит.','Scout, this district has lost power. The last evacuation team is silent.'],
        ['operator','Зачисти подход к генератору. Нам нужен аварийный передатчик.','Clear the generator approach. We need the emergency transmitter.']]),
    storyClip('power','Генератор включён','Power restored',[
        ['operator','Свет есть. Теперь дадим им услышать, что город ещё держится.','We have light. Now let them hear that the city is still holding.']]),
    storyClip('recording','Запись лесной заставы','Forest recording',[
        ['recording','Они находят нас даже при выключенных маяках…','They find us even with the beacons switched off…'],
        ['operator','Это лесная застава. Сохраняю координаты. Сначала выведем людей из города.','That is the forest outpost. Saving coordinates. First, we get our people out of the city.']]),
    storyClip('relay','Удержание передатчика','Transmitter defense',[
        ['operator','Передача началась. Держись рядом, пока группа подтверждает маршрут.','Transmission started. Stay close while the team confirms its route.']]),
    storyClip('evac','Эвакуация','Evacuation',[
        ['operator','Группа услышала нас. Путь к эвакуации отмечен. Возвращайся.','The team heard us. Evacuation is marked. Get back safely.']]),
    storyClip('outro','Связь восстановлена','Contact restored',[
        ['operator','Люди вышли из района. Твой сигнал дал им дорогу домой.','The team is out of the district. Your signal gave them a way home.'],
        ['operator','Теперь — к лесной заставе. Узнаем, кто продолжает звать на помощь.','Now for the forest outpost. We will find out who is still calling for help.']])
]);
storyChapter('forest','Чужая частота','Foreign Frequency',[
    storyClip('intro','Сигнал бедствия','Distress signal',[
        ['operator','Застава повторяет один и тот же сигнал бедствия. Патруль не вернулся.','The outpost repeats the same distress signal. The patrol has not returned.'],
        ['operator','Смотри на следы среди деревьев. Не всё, что движется, видно сразу.','Watch for traces among the trees. Not everything that moves can be seen.']]),
    storyClip('beat','Приманка','The lure',[
        ['scout','Слова повторяются. Даже помехи одинаковые.','The words repeat. Even the interference is identical.'],
        ['operator','Это запись. Заставу превратили в приманку. Ищи источник управляющей частоты.','It is a recording. The outpost is a lure. Look for the source of the control frequency.']]),
    storyClip('outro','Память передатчика','Transmitter memory',[
        ['operator','Сигнал больше не уходит в эфир. Данные передатчика у нас.','The distress signal is off the air. We have the transmitter data.'],
        ['operator','Команды приходили со старой станции среди руин. След ведёт туда.','The commands came from an old station in the ruins. That is our next lead.']])
]);
storyChapter('ruins','Слепая зона','Blind Spot',[
    storyClip('intro','Подход к станции','Station approach',[
        ['operator','Снайперы закрывают подходы к архиву. Лазер выдаст их раньше выстрела.','Snipers cover the archive approaches. Their lasers will give them away before they fire.'],
        ['operator','Двигайся между укрытиями. Нам нужны данные станции.','Move between cover. We need the station data.']]),
    storyClip('beat','Довоенная схема','Prewar defense plan',[
        ['operator','Эти позиции не случайны. Они повторяют старую схему обороны.','These positions are deliberate. They follow an old defense plan.'],
        ['scout','Значит, у них есть доступ к довоенным архивам.','Then they have access to the prewar archives.']]),
    storyClip('outro','Резервный пункт','Reserve command post',[
        ['operator','В архиве указан резервный командный пункт. Старый замок.','The archive identifies a reserve command post. The old castle.'],
        ['operator','Выходи со станции. Теперь мы знаем, где искать следующую часть сети.','Leave the station. Now we know where to find the next part of the network.']])
]);
storyChapter('castle','Последняя крепость','The Last Fortress',[
    storyClip('intro','Захваченный пункт','Captured command post',[
        ['operator','Командный пункт захвачен. Внутри остались сведения о питании сети.','The command post is occupied. Network power records are still inside.'],
        ['operator','Щиты держат проходы. Ищи возможность обойти их и не оставляй медикам времени.','Shields hold the passages. Find a flank and do not give the medics time.']]),
    storyClip('beat','Внутренняя оборона','Inner defenses',[
        ['operator','Они защищают не стены, а сведения за ними. Держись ближе к укрытиям.','They are defending the records, not the walls. Stay close to cover.'],
        ['scout','До командного терминала уже недалеко.','The command terminal is close.']]),
    storyClip('outro','Цена отключения','The cost of a blackout',[
        ['operator','Захваченные узлы питаются от электростанции. Но от неё зависит и город.','The captured nodes draw power from the power plant. So does the city.'],
        ['operator','Уничтожить станцию нельзя. Придётся оставить свет нашим и отключить только вражеский контур.','We cannot destroy it. We must keep our lights on and isolate the enemy circuit.']])
]);
storyChapter('powerplant','Оставить свет','Keep the Lights On',[
    storyClip('intro','Разделить контуры','Separate the circuits',[
        ['operator','На станции две сети стали одной. Отрежем противника, не оставляя город без света.','Two power networks have become one. We must cut off the enemy without blacking out the city.'],
        ['operator','Удержи позицию, пока мы готовим переключение.','Hold your position while we prepare the transfer.']]),
    storyClip('beat','Попытка перехвата','Attempted takeover',[
        ['operator','Противник пытается вернуть управление. Не дай ему сорвать переключение.','The enemy is trying to regain control. Do not let them interrupt the transfer.'],
        ['scout','Городская линия всё ещё под напряжением.','The city line is still live.']]),
    storyClip('outro','Свет остаётся','The lights stay on',[
        ['operator','Город со светом. Захваченный контур отключён.','The city has power. The captured circuit is disconnected.'],
        ['operator','Но сеть уже ищет обход. Мобильные источники собирают на заводе.','But the network is finding a way around us. Mobile sources are being assembled at the factory.']])
]);
storyChapter('factory','Снять с конвейера','Off the Production Line',[
    storyClip('intro','Мобильные узлы','Mobile nodes',[
        ['operator','Завод собирает мобильные ретрансляторы. Если они уйдут, противник восстановит координацию.','The factory is building mobile relays. If they leave, the enemy regains coordination.'],
        ['operator','Снайперы контролируют галереи. Подозрительные ящики проверяй выстрелом.','Snipers control the galleries. Test suspicious crates with a shot.']]),
    storyClip('beat','Груз уже вышел','A shipment has left',[
        ['operator','В отгрузках есть готовый модуль. Один уже покинул территорию.','The shipment records list a completed module. One has already left the site.'],
        ['scout','Тогда заберём маршрут, пока не ушли остальные.','Then we take the route data before the others leave.']]),
    storyClip('outro','Маршрут отгрузки','Shipment route',[
        ['operator','Оставшиеся модули не уйдут. Производство остановлено.','The remaining modules will not leave. Production is stopped.'],
        ['operator','Последний груз идёт через каньон. Перехватим его там.','The last shipment is moving through the canyon. We will intercept it there.']])
]);
storyChapter('canyon','Перехват','Interception',[
    storyClip('intro','Транспортный коридор','Transport corridor',[
        ['operator','Мобильный узел прибыл в каньон. Пока он здесь, его ещё можно перехватить.','The mobile node has reached the canyon. We can still intercept it while it is here.'],
        ['operator','Оцени позиции с высоты и перекрой охране путь.','Study the positions from above and cut off the guards.']]),
    storyClip('beat','Опасность под ногами','Danger below',[
        ['operator','Открытое место простреливается. Выбирай укрытие до того, как начнёшь спуск.','The open ground is exposed. Choose cover before you descend.'],
        ['scout','Вижу узел. Он связан с городской антенной.','I see the node. It is linked to the city antenna.']]),
    storyClip('outro','Наведение на антенну','Antenna guidance',[
        ['operator','В модуле — система наведения на городскую антенну.','The module contains a guidance system for the city antenna.'],
        ['operator','Нужно подняться выше помех и отключить дальнюю связь.','We must get above the interference and cut off long-range communication.']])
]);
storyChapter('roofs','Выше помех','Above the Interference',[
    storyClip('intro','Антенна над городом','Antenna above the city',[
        ['operator','Антенна передаёт координаты уцелевших позиций сопротивления.','The antenna is broadcasting the coordinates of surviving resistance positions.'],
        ['operator','Пользуйся переходами и укрытиями. Наша цель — сигнал, а не прыжки над пропастью.','Use the crossings and cover. Our target is the signal, not the gaps between rooftops.']]),
    storyClip('beat','Защитник антенны','Antenna defender',[
        ['operator','У антенны сильные помехи. Следи за краем, если почувствуешь рывок.','There is heavy interference near the antenna. Watch the edge if you feel a pull.'],
        ['scout','В сигнале есть ещё один пакет. Сохраняю.','There is another packet in the signal. Saving it.']]),
    storyClip('outro','Координаты комплекса','Complex coordinates',[
        ['operator','Передача координат остановлена. Пакет ведёт к арктическому комплексу.','The coordinate broadcast has stopped. The packet leads to an Arctic complex.'],
        ['operator','Там хранится аварийный ключ доступа к центральной сети.','The emergency access key to the central network is stored there.']])
]);
storyChapter('arctic','Холодный архив','Cold Archive',[
    storyClip('intro','Аварийный ключ','Emergency key',[
        ['operator','Противник стирает архив. Нам нужен аварийный ключ отключения «АРЕНЫ».','The enemy is erasing the archive. We need the ARENA emergency shutdown key.'],
        ['operator','Прикрой извлечение данных. Мы не можем потерять этот шанс.','Cover the data extraction. We cannot lose this chance.']]),
    storyClip('beat','Физическая доставка','Physical delivery',[
        ['operator','Доступ подтверждён, но удалённую команду сеть не примет.','Access confirmed, but the network will reject a remote command.'],
        ['operator','Ключ придётся физически доставить к центральному ретранслятору.','The key must be delivered to the central relay in person.']]),
    storyClip('outro','Архив сохранён','Archive secured',[
        ['scout','Данные со мной. Архив удалось сохранить.','I have the data. The archive is safe.'],
        ['operator','До ретранслятора можно добраться через порт. Это наш единственный маршрут.','We can reach the relay through the harbor. It is our only route.']])
]);
storyChapter('harbor','Последний рейс','The Last Crossing',[
    storyClip('intro','Путь через порт','Through the harbor',[
        ['operator','Порт — последний путь к центральному узлу. Его перекрывает тяжёлый противник.','The harbor is the last route to the central node. A heavy enemy is blocking it.'],
        ['operator','Освободи площадку. Транспорт не подойдёт под огнём.','Secure the area. The transport cannot approach under fire.']]),
    storyClip('beat','Последний заслон','The last blockade',[
        ['operator','Держись в движении. Между тобой и ретранслятором остался этот заслон.','Keep moving. This blockade is all that stands between you and the relay.'],
        ['scout','Ключ цел. Продолжаю прорыв.','The key is intact. Continuing the advance.']]),
    storyClip('outro','Аварийный запуск','Emergency startup',[
        ['operator','Путь свободен. Транспорт идёт к ретранслятору.','The route is clear. The transport is heading for the relay.'],
        ['operator','Сеть начала аварийный запуск. Это последняя возможность остановить прорыв.','The network has begun an emergency startup. This is our last chance to stop the breakthrough.']])
]);
storyChapter('relay','Радиомолчание','Radio Silence',[
    storyClip('intro','Центральный ретранслятор','The central relay',[
        ['operator','Ключ доставлен. Командир удерживает ретранслятор и готовит прорыв.','The key is here. The Commander holds the relay and is preparing the breakthrough.'],
        ['operator','Лиши его поддержки. Затем доберёмся до центрального пульта.','Take away his support. Then we can reach the central console.']]),
    storyClip('beat','Разорвать управление','Break their control',[
        ['operator','Медики поддерживают Командира. Разорви эту цепь.','The medics are keeping the Commander alive. Break that chain.'],
        ['scout','Если мы отключим сеть здесь, остальные районы получат шанс.','If we shut down the network here, the other districts have a chance.']]),
    storyClip('outro','Снова слышим друг друга','We can hear each other again',[
        ['operator','Ключ принят. Вражеские маяки гаснут. Управляющие команды оборвались.','Key accepted. Enemy beacons are going dark. Their command signal is cut.'],
        ['districts','Город на связи. Застава на связи.','City reporting. Outpost reporting.'],
        ['operator','Город на связи. Застава на связи. Мы снова слышим друг друга.','The city is on the air. The outpost is on the air. We can hear each other again.'],
        ['operator','Город обеспечен энергией. Производство остановлено. Архив сохранён. Сеть освобождена.','The city has power. Production is stopped. The archive is safe. The network is free.']])
]);
