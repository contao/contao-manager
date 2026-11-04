<template>
    <div class="user-manager__item">
        <div class="user-manager__ribbon user-manager__ribbon--hint user-manager__ribbon--primary" :title="$t('ui.user-manager.passkeyTitle')" v-if="user.passkey">
            {{ $t('ui.user-manager.passkey') }}
        </div>
        <div class="user-manager__ribbon user-manager__ribbon--hint user-manager__ribbon--primary" :title="$t('ui.user-manager.2faEnabled')" v-else-if="user.totp_enabled">
            {{ $t('ui.user-manager.2fa') }}
        </div>
        <div class="user-manager__ribbon user-manager__ribbon--hint user-manager__ribbon--warning" :title="$t('ui.user-manager.2faDisabled')" v-else>
            {{ $t('ui.user-manager.2fa') }}
        </div>
        <div class="user-manager__username">{{ user.username }}</div>
        <user-scope readonly label="Permissions" :model-value="user.scope" class="user-manager__scope" />

        <template v-if="tokens && tokens.length">
            <h3 class="user-manager__tokens">{{ $t('ui.user-manager.tokens') }}</h3>
            <user-token inline :token="token" v-for="token in tokens" :key="token.id" @reload="$emit('reload')" />
        </template>

        <div class="user-manager__spacer"></div>

        <button class="widget-button" @click="changePassword" v-if="currentUser === user.username && !hasPasskey">
            {{ $t('ui.user-manager.changePassword') }}
        </button>
        <button class="widget-button" @click="setupTotp" v-if="currentUser === user.username && !hasPasskey && !hasTotp">
            {{ $t('ui.user-manager.setupTotp') }}
        </button>
        <button class="widget-button" @click="disableTotp" v-if="currentUser === user.username && !hasPasskey && hasTotp">
            {{ $t('ui.user-manager.disableTotp') }}
        </button>
        <button class="widget-button widget-button--alert widget-button--trash" @click="deleteUser" v-if="currentUser !== user.username">
            {{ $t('ui.user-manager.delete') }}
        </button>
    </div>
</template>

<script>
import UserToken from '@/components/routes/Users/UserToken.vue';
import { mapGetters, mapState } from 'vuex';
import scopes from '@/scopes';
import ChangePassword from '@/components/routes/Users/ChangePassword.vue';
import DisableTotp from '@/components/routes/Users/DisableTotp.vue';
import SetupTotp from '@/components/routes/Users/SetupTotp.vue';
import UserScope from '@/components/routes/Users/UserScope.vue';

export default {
    components: { UserToken, UserScope },

    props: {
        user: Object,
        tokens: Array,
    },

    computed: {
        ...mapState('auth', { currentUser: 'username', hasTotp: 'totpEnabled', hasPasskey: 'passkey' }),
        ...mapGetters('auth', ['isGranted']),
        scopes: () => scopes,
    },

    methods: {
        changePassword() {
            this.$store.commit('modals/open', { id: 'change-password', component: ChangePassword });
        },

        setupTotp() {
            this.$store.commit('modals/open', { id: 'setup-totp', component: SetupTotp });
        },

        disableTotp() {
            this.$store.commit('modals/open', { id: 'disable-totp', component: DisableTotp });
        },

        async deleteUser() {
            if (confirm(this.$t('ui.user-manager.deleteConfirm', { username: this.user.username }))) {
                await this.$request.delete(`api/users/${this.user.username}`);
                this.$notify.success(this.$t('ui.user-manager.deleted', { username: this.user.username }));
                this.$emit('reload');
            }
        },
    },
};
</script>
