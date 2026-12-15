package com.meteucar.mulakatslot.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.meteucar.mulakatslot.TestcontainersConfiguration;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Yeni hesapta kabul edilen koşul sürümü ve zamanı kaydediliyor mu. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
class TermsAcceptanceTest {

    private static final String GITHUB_ID = "gh-terms";

    @Autowired
    private AppUserService appUserService;

    @Autowired
    private AppUserRepository appUserRepository;

    @Autowired
    private JdbcClient jdbcClient;

    @BeforeEach
    void setUp() {
        appUserRepository.deleteAll();
    }

    @Test
    void newUserGetsTheCurrentTermsVersionAndAcceptanceTime() {
        OffsetDateTime before = OffsetDateTime.now();
        appUserService.upsertFromGithub(GITHUB_ID, "metecode");

        AppUser user = reload();
        assertThat(user.getTermsVersion()).isEqualTo(TermsVersion.CURRENT);
        // Postgres mikrosaniyeye yuvarlar; saniyelik pay yeterli.
        assertThat(user.getTermsAcceptedAt())
                .isBetween(before.minusSeconds(1), OffsetDateTime.now().plusSeconds(1));
    }

    @Test
    void existingUserWithoutTermsStaysNullAfterLogin() {
        appUserRepository.save(new AppUser(GITHUB_ID, "eski-ad"));

        appUserService.upsertFromGithub(GITHUB_ID, "yeni-ad");

        AppUser user = reload();
        assertThat(user.getUsername()).isEqualTo("yeni-ad");
        assertThat(user.getTermsVersion()).isNull();
        assertThat(user.getTermsAcceptedAt()).isNull();
    }

    @Test
    void laterLoginDoesNotOverwriteAnOlderAcceptance() {
        AppUser existing = new AppUser(GITHUB_ID, "metecode");
        OffsetDateTime acceptedAt = OffsetDateTime.parse("2026-01-02T03:04:05Z");
        existing.acceptTerms("2026-01-01", acceptedAt);
        appUserRepository.save(existing);

        appUserService.upsertFromGithub(GITHUB_ID, "metecode");

        AppUser user = reload();
        assertThat(user.getTermsVersion()).isEqualTo("2026-01-01");
        assertThat(user.getTermsAcceptedAt().toInstant()).isEqualTo(acceptedAt.toInstant());
    }

    @Test
    void versionWithoutAcceptanceTimeIsRejected() {
        appUserRepository.save(new AppUser(GITHUB_ID, "metecode"));

        assertThatThrownBy(() -> jdbcClient
                .sql("UPDATE app_user SET terms_version = '2026-12-15' WHERE github_id = ?")
                .param(GITHUB_ID)
                .update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private AppUser reload() {
        return appUserRepository.findByGithubId(GITHUB_ID).orElseThrow();
    }
}
