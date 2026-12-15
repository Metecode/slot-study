package com.meteucar.mulakatslot.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "app_user")
public class AppUser {

    @Id
    @GeneratedValue
    @UuidGenerator
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @Column(name = "github_id", nullable = false, unique = true)
    private String githubId;

    @Column(name = "username", nullable = false)
    private String username;

    // DB tarafında DEFAULT now() var, Java katmanı hiç yazmıyor.
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    /** Kabul edilen koşulların sürümü; V5'ten önceki kullanıcılarda null. */
    @Column(name = "terms_version")
    private String termsVersion;

    @Column(name = "terms_accepted_at")
    private OffsetDateTime termsAcceptedAt;

    protected AppUser() {
        // JPA için
    }

    public AppUser(String githubId, String username) {
        this.githubId = githubId;
        this.username = username;
    }

    public UUID getId() {
        return id;
    }

    public String getGithubId() {
        return githubId;
    }

    public void setGithubId(String githubId) {
        this.githubId = githubId;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    /** Sürüm ve zaman birlikte yazılır (bkz. V5, chk_app_user_terms). */
    public void acceptTerms(String version, OffsetDateTime acceptedAt) {
        this.termsVersion = version;
        this.termsAcceptedAt = acceptedAt;
    }

    public String getTermsVersion() {
        return termsVersion;
    }

    public OffsetDateTime getTermsAcceptedAt() {
        return termsAcceptedAt;
    }
}
