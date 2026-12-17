namespace MyProject.Application.Features.PersonalityAssessment;

public sealed record PersonalityQuestion(int Id, string Trait, string Text);

public sealed record PersonalityTraitScore(
    string Trait,
    string Description,
    int Score,
    string Summary);

public sealed record PersonalityQuestionnaireResult(
    int AnsweredQuestionCount,
    DateTime CompletedAtUtc,
    string Disclaimer,
    IReadOnlyList<PersonalityTraitScore> Scores);

public static class PersonalityQuestionnaire
{
    public const int QuestionCount = 250;

    private sealed record QuestionDefinition(PersonalityQuestion Question, bool ReverseScored);

    private sealed record TraitDefinition(
        string Name,
        string Description,
        string LowSummary,
        string MidSummary,
        string HighSummary,
        string Prompts);

    private static readonly TraitDefinition[] Traits =
    [
        new(
            "Yeniliğe açıklık",
            "Yeni fikirlere, deneyimlere ve farklı bakış açılarına ilgi duyma eğilimi.",
            "Bu yanıtlarda tanıdık ve denenmiş seçeneklere daha yakın olduğunu belirttin.",
            "Bu yanıtlarda tanıdık olanla yeniyi deneme arasında dengeli bir yaklaşım belirttin.",
            "Bu yanıtlarda yeni fikirleri ve deneyimleri keşfetmeye daha yakın olduğunu belirttin.",
            """
Yeni bir konu gördüğümde ayrıntılarını merak ederim.
~Günlük hayatımda bildiğim yolları tercih ederim.
Farklı kültürler hakkında bir şeyler öğrenmek hoşuma gider.
~Sanat eserleri üzerine konuşmak bana pek ilginç gelmez.
Bir fikre hemen katılmak yerine başka açılardan da düşünürüm.
~Alıştığım yemeklerin dışına çıkmayı pek sevmem.
Yeni bir beceri öğrenmek için zaman ayırabilirim.
~Soyut konular üzerine düşünmekten çabuk sıkılırım.
Bir hikâyedeki karakterlerin neden öyle davrandığını merak ederim.
~Bir şey işe yarıyorsa nasıl çalıştığını bilmem gerekmiyor.
Müzik, resim veya yazı gibi yaratıcı işlerle ilgilenmek hoşuma gider.
~Alışılmadık fikirleri çoğu zaman gereksiz bulurum.
Bir konuyu öğrenirken farklı kaynaklara bakarım.
~Yeni bir yere gitmek yerine bildiğim yerlerde vakit geçirmeyi seçerim.
Hayal gücü gerektiren uğraşlardan keyif alırım.
~Bir konu hakkında çok soru sorulmasını yorucu bulurum.
Günlük bir olaya farklı bir gözle bakmayı deneyebilirim.
~Bir planın değişmesi beni çoğunlukla rahatsız eder.
Bilmediğim bir konuda araştırma yapmak ilgimi çeker.
~Daha önce denemediğim etkinliklere katılmaya yanaşmam.
Bir düşüncenin ardındaki nedenleri anlamaya çalışırım.
~Kuralları ve alışılmış yöntemleri sorgulamadan izlemeyi tercih ederim.
Yeni bir hobi denemek bana heyecan verir.
~Gerçek hayatta işe yaramayan fikirlerle ilgilenmem.
Farklı yaşam biçimlerinin nedenlerini anlamaya çalışırım.
~Bir konuda tek bir doğru cevap olduğuna inanma eğilimindeyim.
Bir kitabın veya filmin bende uyandırdığı duyguları düşünürüm.
~Farklı bir görüş duyduğumda konuyu değiştirmek isterim.
Yeni bir şey öğrenirken hata yapmaktan çok çekinmem.
~Rutinimde küçük değişiklikler yapmayı bile çoğu zaman istemem.
Gördüğüm bir şeyin nasıl tasarlandığını merak ederim.
~Bir sorunu çözerken daha önce kullandığım yöntemi seçerim.
Bir konuya ilişkin alışılmadık örnekleri dinlemek hoşuma gider.
~Farklı düşüncelerle karşılaşınca kendi fikrimi gözden geçirmem.
Bir fikri uygulamadan önce olası sonuçlarını hayal ederim.
~Yeni deneyimlerin çoğunun zaman kaybı olduğunu düşünürüm.
Bir yerin tarihini ve geçmişini öğrenmek ilgimi çeker.
~İlgi alanlarımın dışındaki konuları merak etmem.
Bir işi yapmanın birden fazla yolu olabileceğini düşünürüm.
~Gün içinde sürprizlerle karşılaşmaktansa her şeyin aynı kalmasını isterim.
Yeni bir fikir duyunca üzerinde biraz düşünürüm.
~Bir şeyin farklı yapılması gerektiğini düşünmek beni huzursuz eder.
Kendi görüşümden farklı bir düşünceyi anlamaya çalışırım.
~Değişik müzik türlerini dinlemeye pek açık değilim.
Gözlemlediğim bir olayın bende bıraktığı izlenimi fark ederim.
~Öğrenmek için yeni bir konu seçmekte zorlanırım.
Bir işi daha yaratıcı hâle getirecek yollar ararım.
~Alışılmışın dışındaki önerilere genellikle kapalıyım.
Farklı seçenekleri karşılaştırmak bana keyif verir.
~Günlük hayatımda yeni şeyler denemeye ihtiyaç duymam.
"""),
        new(
            "Düzen ve sorumluluk",
            "Plan yapma, işleri takip etme ve verilen sözleri yerine getirme eğilimi.",
            "Bu yanıtlarda daha esnek ve anlık ilerleyen bir çalışma biçimine yakın olduğunu belirttin.",
            "Bu yanıtlarda planlı olmakla gerektiğinde esnek davranmak arasında denge belirttin.",
            "Bu yanıtlarda işleri planlama ve tamamlamayı yakından takip etmeye daha yakın olduğunu belirttin.",
            """
Yapmam gereken işleri aklımda tutmak için not alırım.
~İşleri çoğu zaman son ana bırakırım.
Bir işe başlamadan önce nasıl ilerleyeceğimi düşünürüm.
~Dağınık bir ortamda çalışmak beni pek rahatsız etmez.
Üstlendiğim işi zamanında bitirmeye çalışırım.
~Küçük ayrıntıları kontrol etmeyi gereksiz bulurum.
Önemli bir randevuyu unutmamak için hatırlatıcı kurarım.
~Bir işi yarım bırakıp başka bir işe geçmem sık olur.
Verdiğim sözleri tutmaya özen gösteririm.
~Plan yapmaktansa o an ne gelirse onu yapmayı seçerim.
Bir görevin ne kadar süreceğini önceden tahmin etmeye çalışırım.
~Sonuçları düşünmeden karar verdiğim olur.
Kullandığım eşyaları işim bitince yerine koyarım.
~Bir işi bitirmek için kendime belirlediğim süreleri sık sık kaçırırım.
Başladığım işi tamamlamadan bırakmamaya çalışırım.
~Yapılacak işler birikince hangisinden başlayacağımı seçmem zorlaşır.
Bir işi teslim etmeden önce gözden geçiririm.
~Günlük planım bozulduğunda geri kalanını toparlamakta zorlanırım.
Önemli bir işi küçük adımlara bölerek ilerlerim.
~Düzenli çalışmak için kendimi çoğu zaman zorlamam gerekir.
Bir görevi kabul etmeden önce gereken zamanı düşünürüm.
~Gecikmemek için yola ne zaman çıkacağımı hesaplamam.
Evde veya çalışma alanımda temel bir düzen kurarım.
~Bir şeyleri nereye koyduğumu sık sık unuturum.
Zor olsa da sorumluluklarımı yerine getirmeye çalışırım.
~Bir hedef koyduğumda ona bağlı kalmakta zorlanırım.
Ertelediğim işleri fark edip tamamlamak için adım atarım.
~Ayrıntılı işlerde dikkatim çabuk dağılır.
Bir işi yaparken hata yapmamak için dikkat ederim.
~Kurallara uymayı yalnızca biri kontrol ediyorsa önemserim.
Kendi hedeflerim için düzenli zaman ayırırım.
~Günlük işlerimin hangisinin daha önemli olduğunu belirlemem.
Bir sorun çıktığında çözmek için sorumluluk alırım.
~Yardım etmem gerektiğini bilsem de çoğu zaman ertelerim.
Bir işin sonucunu etkileyecek ayrıntıları kontrol ederim.
~Planlarımı yazsam bile çoğu zaman takip etmem.
Bir işi bitirmek için dikkatimi bir süre aynı yerde tutabilirim.
~Çok adımlı işleri baştan sona takip etmek bana zor gelir.
Kullandığım zamanı boşa harcamamaya çalışırım.
~İşleri yetiştirmek için başkalarının beni uyarmasını beklerim.
Bir görevi kabul ettiysem elimden geleni yaparım.
~Bir hata yaptığımda düzeltmeyi sonraya bırakırım.
İşlerimi kolaylaştıracak basit bir plan hazırlayabilirim.
~Sıkıcı görevleri bitirmeden bırakma eğilimindeyim.
Gün içinde yapacaklarımı kabaca sıraya koyarım.
~Önemli bir işi hazırlıksız yapmayı sorun etmem.
Bir işte ilerleyip ilerlemediğimi ara sıra kontrol ederim.
~Düzenli alışkanlıklar edinmek bana göre değil.
Zamanında yetişmek için önceden hazırlık yaparım.
~Yapmam gerekenleri unutmak benim için olağan bir durumdur.
"""),
        new(
            "Sosyal enerji",
            "İnsanlarla bir arada olma ve sosyal ortamlarda kendini gösterme eğilimi.",
            "Bu yanıtlarda daha sakin ve kendi başına vakit geçirmeye yakın olduğunu belirttin.",
            "Bu yanıtlarda tek başına kalmakla insanlarla vakit geçirmek arasında denge belirttin.",
            "Bu yanıtlarda insanlarla bir arada olmaktan ve sohbete katılmaktan daha çok enerji aldığını belirttin.",
            """
Yeni tanıştığım biriyle sohbet başlatabilirim.
~Kalabalık ortamlarda genellikle geri planda kalmayı seçerim.
Arkadaşlarımla birlikte etkinlik yapmaktan keyif alırım.
~Bir grupta konuşmak yerine dinlemeyi tercih ederim.
Bir ortama girdiğimde insanlarla tanışmaya açık olurum.
~Uzun sohbetlerden sonra yalnız kalmaya ihtiyaç duyarım.
Düşüncelerimi başkalarıyla paylaşmaktan çekinmem.
~Dikkatin üzerimde olmasını istemem.
Bir grup içinde konuşmaya katkı sunarım.
~Yeni insanlarla tanışmak bana zor gelir.
Yakınlarımla sık sık iletişim kurarım.
~Boş zamanımda çoğunlukla tek başıma olmayı seçerim.
Bir topluluk etkinliğine katılmak beni canlandırır.
~Sohbet sırasında kendimden söz etmekte zorlanırım.
İnsanlarla bir arada olduğumda genellikle enerjik hissederim.
~Bir toplantıda fikrimi söylemeden önce uzun süre beklerim.
Başkalarını ortak bir etkinliğe davet edebilirim.
~Yabancıların olduğu bir ortamda sessiz kalırım.
Neşeli olduğumda bunu çevremdekilerle paylaşırım.
~Sosyal planları çoğu zaman geri çeviririm.
İlgi duyduğum bir konuda konuşmayı severim.
~Bir grup içinde yeni bir şey söylemekten kaçınırım.
İnsanlarla yüz yüze görüşmek bana iyi gelir.
~Bir etkinlikte kalabalıktan uzak bir köşe ararım.
Bir ekipte görev almaya istekli olurum.
~İnsanlarla tanışmak için ilk adımı genellikle atmam.
Bir arkadaş grubunda konuşmaya kolayca katılırım.
~Küçük gruplar yerine yalnız çalışmayı daha rahat bulurum.
Birine selam verip kısa bir sohbet açabilirim.
~Başkalarının yanında heyecanımı göstermekten kaçınırım.
Sosyal ortamlarda kendimi rahatça ifade ederim.
~Bir sohbetin başlamasını genellikle başkasından beklerim.
Tanıdığım insanlarla bir araya gelmek için zaman ayırırım.
~Kalabalık bir yerde uzun süre kalmaktan hoşlanmam.
Yeni bir gruba katıldığımda insanlarla kaynaşmaya çalışırım.
~İnsanların dikkatini çekmemek için sessiz dururum.
Bir fikri grup içinde anlatırken rahat hissederim.
~Sosyal etkinliklere hazırlanmak bana yorucu gelir.
İnsanlarla konuşurken canlı ve hareketli olabilirim.
~Bir grupta söz almak için uygun anı bulmakta zorlanırım.
Birlikte yapılan işlerde başkalarıyla iletişim kurarım.
~Gün boyunca çok kişiyle konuşmak istemem.
Arkadaşlarımla görüşmek için plan yapabilirim.
~Sohbet ederken kısa yanıtlarla yetinmeyi tercih ederim.
Bir ortamda olumlu duygularımı belli ederim.
~Topluluk önünde konuşma fırsatını mümkünse başkasına bırakırım.
Birlikte gülüp eğlenmek bana iyi gelir.
~Yeni tanıştığım kişilere kendimi tanıtmam zaman alır.
Başkalarıyla ortak ilgi alanı bulmakta zorlanmam.
~Tek başıma geçirdiğim zaman genellikle sosyal zamandan daha çekicidir.
"""),
        new(
            "Uyum ve anlayış",
            "Başkalarının duygularını gözetme, iş birliği yapma ve anlaşmazlıkları çözme eğilimi.",
            "Bu yanıtlarda kendi görüşünü daha doğrudan savunmaya yakın olduğunu belirttin.",
            "Bu yanıtlarda kendi ihtiyaçlarınla başkalarının ihtiyaçlarını birlikte gözettiğini belirttin.",
            "Bu yanıtlarda iş birliğine ve karşı tarafı anlamaya daha çok önem verdiğini belirttin.",
            """
Birinin derdini anlatırken sözünü kesmeden dinlerim.
~Bir anlaşmazlıkta karşı tarafın ne hissettiğini düşünmem.
Bir işi paylaşırken herkesin katkı sunmasına dikkat ederim.
~Birinin hatasını yüzüne sertçe söylemekte sakınca görmem.
İnsanların benden farklı düşünmesine saygı duyarım.
~Bir konuda kendi isteğim olsun diye ısrar ederim.
Birinden yardım isterken onun durumunu da gözetirim.
~Bir tartışmada kazanmak, anlaşmaktan daha önemlidir.
Birinin zorlandığını fark edersem destek olmayı teklif ederim.
~Birisi bana katılmadığında ona karşı sabırsız davranırım.
Ortak bir çözüm bulmak için kendi fikrimi gözden geçirebilirim.
~Başkalarının küçük hatalarını kolayca eleştiririm.
Bir ekipte başkalarının emeğini takdir ederim.
~Kendi işim bitince başkalarının işine aldırmam.
Bir konuşmada herkesin fikrini söylemesine fırsat tanırım.
~Birine kızdığımda bunu kırıcı sözlerle belli ederim.
Başkasının başarısına içtenlikle sevinebilirim.
~İnsanların niyetinden şüphelenmeye yatkınım.
Gergin bir konuşmayı sakinleştirmeye çalışırım.
~İnsanlarla çalışırken kendi yöntemimin uygulanmasını beklerim.
Birinden özür dilemem gerekiyorsa bunu yaparım.
~Bana yapılan iyiliği çoğu zaman hatırlamam.
İnsanların içinde bulunduğu koşulları anlamaya çalışırım.
~Bir işi yaparken başkalarının ihtiyaçlarını dikkate almam.
Bir anlaşmazlıkta ortak noktaları ararım.
~Birinden hoşlanmadığımda bunu ona belli ederim.
İnsanlarla konuşurken nazik bir dil kullanmaya özen gösteririm.
~Biri yavaş davrandığında ona karşı sertleşirim.
Yardım isteyen birini elimden geldiğince geri çevirmem.
~Başkalarının duygularını fark etmekte çoğu zaman zorlanırım.
Birlikte çalışırken görevleri başkalarıyla adil biçimde paylaşırım.
~Biri benimle aynı fikirde olmadığında onun düşüncesini önemsemem.
Birini eleştirmeden önce içinde bulunduğu durumu anlamaya çalışırım.
~Başkalarının isteği planımı değiştirince rahatsız olurum.
Bir anlaşmazlık çıktığında sakin biçimde konuşmaya çalışırım.
~Bana yararı yoksa başkasına yardım etmem gerektiğini düşünmem.
Birinin iyi yaptığı şeyleri fark edip söyleyebilirim.
~Birinin derdini dinlemek bana zaman kaybı gibi gelir.
Konuşurken karşımdaki kişinin bakış açısını anlamak isterim.
~Biri önüme engel çıkarırsa ona sert karşılık verebilirim.
Başkalarının kişisel alanına saygı gösteririm.
~Hata yapan birini affetmekte zorlanırım.
Bir ekipte kendi katkımı adil biçimde değerlendiririm.
~Haklı olduğumu kanıtlamak için başkasının sözünü kesebilirim.
Zor bir gün geçiren birine anlayışla yaklaşırım.
~İstemediğim bir isteği geri çevirirken sert davranırım.
Başkalarının fikrini dinleyip yararlı olanı işime katarım.
~İnsanların sorunlarını kendilerinin çözmesi gerektiğini düşünüp uzak dururum.
Bir yanlış anlaşılma olduğunda ne olduğunu sorup anlamaya çalışırım.
~Sevmediğim birinin iyi yanlarını görmek istemem.
"""),
        new(
            "Duygusal hassasiyet",
            "Günlük olayların duygularını ne kadar güçlü ve uzun süre etkilediğine ilişkin eğilim.",
            "Bu yanıtlarda zorlayıcı olaylardan sonra daha çabuk toparlandığını belirttin.",
            "Bu yanıtlarda duygularının etkisi ve toparlanma sürenin duruma göre değiştiğini belirttin.",
            "Bu yanıtlarda bazı olayların duygularını daha güçlü etkileyebildiğini belirttin.",
            """
Beklenmedik bir sorun çıktığında uzun süre etkisinde kalırım.
~Zor bir olaydan sonra genellikle kısa sürede toparlanırım.
Bir şeyi beklerken aklıma olumsuz ihtimaller gelebilir.
~Yoğun bir günde bile sakin kalmak benim için kolaydır.
Eleştiri duyduğumda bunu uzun süre düşünebilirim.
~Bir aksilik olduğunda kendime çabuk güvenim gelir.
Önemli bir karar öncesinde endişelenebilirim.
~Günlük sorunlar ruh hâlimi pek değiştirmez.
Gergin bir ortamda bedenimdeki değişiklikleri fark ederim.
~Bir hata yaptığımda kendime kızmadan yoluma devam ederim.
Bir yakınımın sorunu beni derinden etkileyebilir.
~Zor bir konuşmadan sonra kısa sürede başka şeylere odaklanırım.
Belirsizlik olduğunda içim rahat etmeyebilir.
~İşler ters gittiğinde duygularımı kolayca dengelerim.
Küçük bir sorun bazen aklımı uzun süre meşgul eder.
~Baskı altındayken düşüncelerimi sakin biçimde toparlarım.
Başkalarının tepkilerini fazla düşünüp kaygılanabilirim.
~Üzücü bir olaydan sonra kendimi hızlıca yeniden iyi hissederim.
Bir konuda yetersiz kaldığımı düşününce moralim bozulur.
~Günlük eleştiriler beni nadiren üzer.
Zaman baskısı olduğunda daha gergin hissederim.
~Beklenmedik değişiklikler karşısında soğukkanlı kalırım.
Üzüldüğümde bunu içimde uzun süre taşıyabilirim.
~Endişeli hissettiğimde kendimi kısa sürede yatıştırabilirim.
Birinin benden memnun olmadığını düşünürsem kaygılanırım.
~Sorunlarımı büyütmeden ele almak benim için kolaydır.
Kalabalık veya gürültülü bir ortam beni çabuk yorabilir.
~Yoğun duygular yaşasam da günlük işlerime devam edebilirim.
Yanlış anlaşılma ihtimali beni huzursuz edebilir.
~Bir aksilik olduğunda sakin bir çözüm bulmakta zorlanmam.
Küçük bir başarısızlık kendime bakışımı etkileyebilir.
~Gelecekte ne olacağı bilinmediğinde rahat kalırım.
Yakınlarımın yaşadığı sıkıntılara karşı hassasım.
~Gergin bir konuşmadan sonra zihnimi kolayca başka konuya veririm.
Üzücü bir haber aldığımda günümün geri kalanı etkilenebilir.
~Bir sorun çıkınca önce sakinleşip sonra düşünürüm.
Baskı altında karar vermek beni zorlayabilir.
~Başkalarının ne düşündüğünü fazla önemsemem.
Bir şey yolunda gitmediğinde kendimi suçlama eğilimim olabilir.
~Bir hata yaptığımı fark edince kendime anlayış gösterebilirim.
Önem verdiğim bir konuda beklemek beni huzursuz eder.
~Günlük kaygılarım kısa sürede azalır.
Başkalarının sert sözleri moralimi kolayca etkileyebilir.
~Aynı anda birkaç işle uğraşırken sakinliğimi korurum.
Bir sorun yaşadıktan sonra neyin ters gittiğini tekrar tekrar düşünebilirim.
~Kötü bir günün ertesi günü genellikle kendimi yenilenmiş hissederim.
Bir yakınımla aram bozulduğunda bunu içimde taşırım.
~Belirsiz bir durum karşısında gerginliğim kolayca artmaz.
Önemli bir işten önce heyecanım kaygıya dönüşebilir.
~Hata veya eleştiri karşısında duygularımı kısa sürede dengelerim.
""")
    ];

    private static readonly QuestionDefinition[] QuestionDefinitions = BuildQuestions();
    private static readonly PersonalityQuestion[] Questions = QuestionDefinitions.Select(item => item.Question).ToArray();

    public static IReadOnlyList<PersonalityQuestion> GetQuestions() => Questions;

    public static PersonalityQuestionnaireResult Calculate(IReadOnlyDictionary<int, int> answers, DateTime completedAtUtc)
    {
        ArgumentNullException.ThrowIfNull(answers);
        if (answers.Count != QuestionCount || Questions.Any(question => !answers.ContainsKey(question.Id)))
            throw new ArgumentException($"Exactly {QuestionCount} unique answers are required.", nameof(answers));
        if (answers.Any(answer => answer.Value is < 1 or > 5))
            throw new ArgumentOutOfRangeException(nameof(answers), "Answers must be between 1 and 5.");

        var scores = Traits.Select((trait, index) =>
        {
            var group = QuestionDefinitions.Skip(index * 50).Take(50);
            var total = group.Sum(question =>
            {
                var response = answers[question.Question.Id];
                return question.ReverseScored ? 6 - response : response;
            });
            var average = total / 50d;
            var score = (int)Math.Round((average - 1) * 25, MidpointRounding.AwayFromZero);
            var summary = average < 2.5 ? trait.LowSummary : average > 3.5 ? trait.HighSummary : trait.MidSummary;
            return new PersonalityTraitScore(trait.Name, trait.Description, score, summary);
        }).ToArray();

        return new PersonalityQuestionnaireResult(
            QuestionCount,
            completedAtUtc,
            "Kendini ve günlük eğilimlerini daha iyi tanıman için hazırlanmış özgün bir öz değerlendirme. Sonuçların, yanıtlarına dayalı kişisel bir özettir.",
            scores);
    }

    private static QuestionDefinition[] BuildQuestions()
    {
        var questions = new List<QuestionDefinition>(QuestionCount);
        foreach (var trait in Traits)
        {
            foreach (var rawLine in trait.Prompts.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var reverseScored = rawLine[0] == '~';
                var text = reverseScored ? rawLine[1..] : rawLine;
                questions.Add(new QuestionDefinition(
                    new PersonalityQuestion(questions.Count + 1, trait.Name, text),
                    reverseScored));
            }
        }

        if (questions.Count != QuestionCount || Traits.Any(trait =>
                questions.Count(question => question.Question.Trait == trait.Name) != 50))
            throw new InvalidOperationException("The personality questionnaire must contain 50 questions per trait.");

        return questions.ToArray();
    }
}
