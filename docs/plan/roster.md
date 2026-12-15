# 고정 명단 (id 약속)

여러 작업이 같은 이름으로 만나야 하는 것들. id 는 바꾸지 않는다.

## 밤손님 (CharacterDef.id = 리그 이름)
| id | 이름 | 한 마디 | 성격 |
|---|---|---|---|
| jokjebi | 족제비 | 닭장 단골 | 기본. 빠르다. 회피 2번. 새총 |
| yeou | 여우 | 구슬 가진 것 | 재주가 세다. 여우구슬 |
| bueongi | 부엉이 | 소리 없는 것 | 치명타, 멀리서 한 발. 활 |
| sak | 삵 | 발톱 | 가까이서 세다. 피를 빤다. 딱총 |
| dokkaebi | 도깨비 | 씨름꾼 | 체력이 많고 묵직하다. 북 |
| neoguri | 너구리 | 덫 놓는 것 | 덫과 아군. 등잔 |
| dukkeobi | 두꺼비 | 독 품은 것 | 독과 장판. 먹물통 |
| horangi | 호랑이 | 담배 피우던 것 | 늦게 풀린다. 크게 한 방. 담뱃대 |

## 연장 (WeaponDef.id = 손에 든 그림 이름)
| id | 이름 | 기운 | 한 줄 |
|---|---|---|---|
| saechong | 새총 | phys | 조약돌 한 발. 빠르고 곧다 |
| hwal | 활 | phys | 모아서 쏜다. 꿰뚫는다 |
| ttakchong | 딱총 | phys | 가까이서 여러 알이 퍼진다 |
| hwaseung | 화승총 | fire | 느리다. 한 발이 아주 세다 |
| buchae | 부채 | wind | 칼바람이 넓게 나가 밀어낸다 |
| bangul | 방울 | moon | 울리면 고리가 퍼진다 |
| yeopjeon | 엽전 꾸러미 | phys | 던진 엽전이 튕겨 다닌다 |
| solip | 솔잎 다발 | poison | 아주 빠르게 쏟아지는 바늘 |
| dokkaebibul | 도깨비불 등 | fire | 느린 불덩이가 닭을 쫓아간다 |
| buk | 북 | phys | 앞을 크게 친다. 멀리 밀어낸다 |
| meokmul | 먹물통 | shadow | 뿌린 자리에 먹물이 고인다 |
| godeureum | 고드름 | frost | 서리 창. 맞으면 언다 |
| banditbul | 반딧불 호롱 | moon | 작은 불빛 여럿이 따라붙는다 |
| horibyeong | 호리병 | wind | 던진 자리에서 닭을 빨아들인다 |
| dambaetdae | 담뱃대 | poison | 연기 뭉치가 퍼지며 머문다 |
| busitdol | 부싯돌 | fire | 짧고 넓은 불꽃을 계속 뿜는다 |
| tteokme | 떡메 | moon | 떡을 던져 올려 내리찍는다 |
| nat | 낫 | wind | 던지면 돌아온다 |
| geomungo | 거문고 | shock | 줄을 튕기면 곧은 벼락이 지나간다 |
| dadeumi | 다듬이 방망이 | phys | 두 개를 번갈아 던진다. 가끔 기절 |
| malttuk | 말뚝 | phys | 굵은 말뚝이 닭을 꿰어 밀고 간다 |
| kkwaenggwari | 꽹과리 | shock | 칠 때마다 벼락이 닭 사이를 건너뛴다 |
| yeouguseul | 여우구슬 | shadow | 구슬이 나갔다 돌아온다 |
| deungjan | 등잔 | fire | 기름을 던져 불바다를 만든다 |

## 경과 바닥 (BiomeDef.id / ground 이름)
| 경 | biome id | ground | 곳 |
|---|---|---|---|
| 초경 | chogyeong | yard | 닭장 마을 — 다진 흙, 짚, 울타리 |
| 이경 | igyeong | alley | 통닭 골목 — 돌바닥, 포장마차, 등롱, 기름 얼룩 |
| 삼경 | samgyeong | hatchery | 알무덤 — 굴 바닥, 둥지, 알껍데기 |
| 사경 | sagyeong | grove | 계림 — 안개 낀 흰 숲, 흰 깃털, 뿌리 |
| 오경 | ogyeong | sunroot | 부상 — 해 뜨는 나무의 뿌리, 불씨, 금 간 빛 |

## 소품 (PropDef.id = 소품 그림 이름)
jangdok(장독, 부서짐) · jipdeomi(짚더미, 부서짐) · ultari(울타리 기둥) · moitong(모이통) · sure(수레) · bawi(바위) ·
geuruteogi(그루터기) · pojangmacha(포장마차) · deungrong(등롱) · gireumtong(기름통, 부서지며 터짐) · dungji(둥지) ·
aldeomi(알 더미, 부서짐) · seoksun(석순) · jajak(자작나무) · ppuri(큰 뿌리) · hwaro(화로) · jangseungdol(돌장승) · sotdae(솟대) · hwaetdae(횃대)

## 아군 (AllyDef.id = 아군 그림 이름)
heosuabi(허수아비) · jangseung(장승) · wisp(도깨비불) · geurimja(그림자 분신) · paengi(팽이) · saekki(새끼 족제비) · banditbul(반딧불 떼) · dukkeobi_saekki(새끼 두꺼비)

## 닭 탄 (ProjectileDef.id, team 1)
eb.pellet(모이알) · eb.egg(알, 던져서 떨어짐) · eb.feather(깃, 빠름) · eb.seed(씨앗, 휜다) · eb.bone(뼈, 회전) ·
eb.ember(불씨, 느림) · eb.kernel(옥수수알, 작고 많음) · eb.shard(서리 조각) · eb.ink(침, 닿으면 둔화)

## 우두머리 (BossDef.id)
| 경 | id | 이름 | 한 줄 |
|---|---|---|---|
| 1 | saebyeokjabi | 새벽잡이 | 마당의 장닭. 돌진과 울음 |
| 1 | alhalmeom | 알할멈 | 알을 품은 늙은 암탉. 알을 쏟아 낸다 |
| 2 | banban | 반반 | 후라이드와 양념, 둘이 하나 |
| 2 | gamasot | 가마솥 | 뚝배기를 뒤집어쓴 삼계. 끓는 국물 |
| 3 | dalgyalgwisin | 달걀귀신 | 얼굴 없는 알의 어미. 사라졌다 나타난다 |
| 3 | mujeongran | 무정란 | 끝내 깨지 않은 거대한 알. 껍데기 속에서 쏜다 |
| 4 | huindak | 흰닭 | 계림의 흰 닭. 깃 폭풍 |
| 4 | ogol | 오골 | 검은 닭 검객. 베고 사라진다 |
| 5 | gyeryong | 계룡 | 닭 머리의 용. 싸움터를 휘감는다 |
| 5 | gajjabonghwang | 가짜 봉황 | 제가 봉황인 줄 아는 닭. 불과 허세 |
| 5(끝) | cheotdak | 첫닭 | 가장 먼저 우는 닭. 마지막 우두머리 |
| 0(숨은) | eomi | 어미 | 해를 품은 것. 조건을 채우면 첫닭 뒤에 나온다 |
